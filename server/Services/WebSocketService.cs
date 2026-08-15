using System.Collections.Concurrent;
using System.Net.WebSockets;
using System.Text;
using System.Text.Json;
using System.Text.Json.Serialization;
using server.Models;
using System.IdentityModel.Tokens.Jwt;
using System.Security.Claims;
using Microsoft.IdentityModel.Tokens;

namespace server.Services
{
    public interface IWebSocketService
    {
        Task HandleWebSocketAsync(WebSocket webSocket, string? token = null);
        Task BroadcastBookingUpdateAsync(BookingUpdateMessage message);
        Task<int> GetConnectionCountAsync();
        Task SendBookingToMasterAsync(int masterId, BookingUpdateMessage message);
    }

    public class WebSocketService : IWebSocketService
    {
        private readonly ILogger<WebSocketService> _logger;
        private static readonly ConcurrentDictionary<string, WebSocketConnection> _connections = new();
        private static readonly object _lock = new object();

        public WebSocketService(ILogger<WebSocketService> logger)
        {
            _logger = logger;
        }

        public async Task HandleWebSocketAsync(WebSocket webSocket, string? token = null)
        {
            var connectionId = Guid.NewGuid().ToString();
            var masterId = ExtractMasterIdFromToken(token);
            var connection = new WebSocketConnection
            {
                Id = connectionId,
                Socket = webSocket,
                ConnectedAt = DateTime.UtcNow,
                Token = token,
                MasterId = masterId 
            };

            _connections.TryAdd(connectionId, connection);

            _logger.LogInformation(
                "[WebSocket] Connection {ConnectionId} established. Token present: {HasToken}. Total connections: {Count}",
                connectionId,
                !string.IsNullOrEmpty(token),
                _connections.Count);

            try
            {
                var buffer = new byte[8192]; // ������� �����
                var receiveTask = Task.Run(async () =>
                {
                    try
                    {
                        while (webSocket.State == WebSocketState.Open)
                        {
                            _logger.LogDebug("[WebSocket] {ConnectionId} Waiting for message...", connectionId);

                            var result = await webSocket.ReceiveAsync(new ArraySegment<byte>(buffer), CancellationToken.None);

                            _logger.LogDebug(
                                "[WebSocket] {ConnectionId} Received message. Type: {MessageType}, Count: {Count}, EndOfMessage: {EndOfMessage}",
                                connectionId,
                                result.MessageType,
                                result.Count,
                                result.EndOfMessage);

                            if (result.MessageType == WebSocketMessageType.Close)
                            {
                                _logger.LogInformation(
                                    "[WebSocket] {ConnectionId} Close message received. CloseStatus: {CloseStatus}, Description: {Description}",
                                    connectionId,
                                    result.CloseStatus,
                                    result.CloseStatusDescription);

                                await webSocket.CloseAsync(
                                    WebSocketCloseStatus.NormalClosure,
                                    "Closed by client",
                                    CancellationToken.None);
                                break;
                            }

                            if (result.MessageType == WebSocketMessageType.Text && result.Count > 0)
                            {
                                var message = Encoding.UTF8.GetString(buffer, 0, result.Count);
                                _logger.LogInformation(
                                    "[WebSocket] {ConnectionId} Text message received. Length: {Length}, Content: {Content}",
                                    connectionId,
                                    message.Length,
                                    message.Length > 200 ? message.Substring(0, 200) + "..." : message);

                                await HandleIncomingMessage(connectionId, message);
                            }
                            else if (result.MessageType == WebSocketMessageType.Binary)
                            {
                                _logger.LogWarning("[WebSocket] {ConnectionId} Binary message received, ignoring", connectionId);
                            }
                        }
                    }
                    catch (WebSocketException ex)
                    {
                        _logger.LogError(ex,
                            "[WebSocket] {ConnectionId} WebSocket exception. ErrorCode: {ErrorCode}, WebSocketErrorCode: {WebSocketErrorCode}",
                            connectionId,
                            ex.ErrorCode,
                            ex.WebSocketErrorCode);
                        throw;
                    }
                    catch (OperationCanceledException ex)
                    {
                        _logger.LogWarning(ex, "[WebSocket] {ConnectionId} Operation cancelled", connectionId);
                        throw;
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "[WebSocket] {ConnectionId} Unexpected error in receive loop", connectionId);
                        throw;
                    }
                });

                await receiveTask;
            }
            catch (WebSocketException ex) when (ex.WebSocketErrorCode == WebSocketError.ConnectionClosedPrematurely)
            {
                _logger.LogWarning(
                    "[WebSocket] {ConnectionId} Connection closed prematurely. This is normal during sleep/network changes. Error: {Error}",
                    connectionId,
                    ex.Message);
            }
            catch (OperationCanceledException)
            {
                _logger.LogInformation("[WebSocket] {ConnectionId} Receive operation cancelled", connectionId);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[WebSocket] {ConnectionId} Fatal error in WebSocket handler", connectionId);
            }
            finally
            {
                // ��������� ����� ���� �� �� ��������
                if (webSocket.State != WebSocketState.Closed && webSocket.State != WebSocketState.Aborted)
                {
                    try
                    {
                        _logger.LogInformation("[WebSocket] {ConnectionId} Closing socket. Current state: {State}", connectionId, webSocket.State);
                        await webSocket.CloseAsync(
                            WebSocketCloseStatus.NormalClosure,
                            "Closing connection",
                            CancellationToken.None);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogWarning(ex, "[WebSocket] {ConnectionId} Error while closing socket", connectionId);
                    }
                }

                _connections.TryRemove(connectionId, out _);

                _logger.LogInformation(
                    "[WebSocket] Connection {ConnectionId} closed. Total connections: {Count}. Duration: {Duration}s",
                    connectionId,
                    _connections.Count,
                    (DateTime.UtcNow - connection.ConnectedAt).TotalSeconds);
            }
        }
private int? ExtractMasterIdFromToken(string? token)
{
    if (string.IsNullOrEmpty(token)) return null;
    
    try
    {
        var tokenHandler = new JwtSecurityTokenHandler();
        if (!tokenHandler.CanReadToken(token)) return null;
        
        var jwtToken = tokenHandler.ReadJwtToken(token);
        var masterIdClaim = jwtToken.Claims.FirstOrDefault(c => 
            c.Type == "MasterId" || c.Type == "sub" || c.Type == ClaimTypes.NameIdentifier);
        
        if (masterIdClaim != null && int.TryParse(masterIdClaim.Value, out int masterId))
        {
            return masterId;
        }
    }
    catch (Exception ex)
    {
        _logger.LogWarning(ex, "Failed to extract MasterId from token");
    }
    
    return null;
}
        private async Task HandleIncomingMessage(string connectionId, string message)
        {
            try
            {
                _logger.LogInformation("[WebSocket] {ConnectionId} Processing incoming message", connectionId);

                using var jsonDoc = JsonDocument.Parse(message);
                var root = jsonDoc.RootElement;

                if (root.TryGetProperty("type", out var typeElement))
                {
                    var messageType = typeElement.GetString();
                    _logger.LogInformation(
                        "[WebSocket] {ConnectionId} Message type: {MessageType}",
                        connectionId,
                        messageType);

                    // ������� ����� ���� ����������
                    switch (messageType)
                    {
                        case "ping":
                            _logger.LogDebug("[WebSocket] {ConnectionId} Ping received", connectionId);
                            await SendMessageAsync(connectionId, new { type = "pong", timestamp = DateTime.UtcNow });
                            break;
                        case "subscribe":
                            if (root.TryGetProperty("channel", out var channelElement))
                            {
                                var channel = channelElement.GetString();
                                _logger.LogInformation("[WebSocket] {ConnectionId} Subscribe to channel: {Channel}", connectionId, channel);
                                // ��� ����� ������ ����� ������� �� ������
                            }
                            break;
                        default:
                            _logger.LogInformation("[WebSocket] {ConnectionId} Unknown message type: {MessageType}", connectionId, messageType);
                            break;
                    }
                }
                else
                {
                    _logger.LogWarning("[WebSocket] {ConnectionId} Message has no 'type' property. Content: {Content}",
                        connectionId,
                        message.Length > 100 ? message.Substring(0, 100) + "..." : message);
                }
            }
            catch (JsonException ex)
            {
                _logger.LogError(ex, "[WebSocket] {ConnectionId} Invalid JSON message. Content: {Content}",
                    connectionId,
                    message.Length > 200 ? message.Substring(0, 200) + "..." : message);
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[WebSocket] {ConnectionId} Error handling incoming message", connectionId);
            }
        }

        private async Task SendMessageAsync(string connectionId, object message)
        {
            if (_connections.TryGetValue(connectionId, out var connection))
            {
                if (connection.Socket.State == WebSocketState.Open)
                {
                    var json = JsonSerializer.Serialize(message, new JsonSerializerOptions
                    {
                        PropertyNamingPolicy = JsonNamingPolicy.CamelCase
                    });

                    var bytes = Encoding.UTF8.GetBytes(json);
                    var arraySegment = new ArraySegment<byte>(bytes);

                    try
                    {
                        await connection.Socket.SendAsync(
                            arraySegment,
                            WebSocketMessageType.Text,
                            true,
                            CancellationToken.None);

                        _logger.LogDebug("[WebSocket] {ConnectionId} Message sent. Length: {Length}", connectionId, bytes.Length);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "[WebSocket] {ConnectionId} Error sending message", connectionId);
                        throw;
                    }
                }
                else
                {
                    _logger.LogWarning("[WebSocket] {ConnectionId} Cannot send message, socket state: {State}",
                        connectionId,
                        connection.Socket.State);
                }
            }
            else
            {
                _logger.LogWarning("[WebSocket] {ConnectionId} Connection not found for sending message", connectionId);
            }
        }

        public async Task BroadcastBookingUpdateAsync(BookingUpdateMessage message)
        {
            var json = JsonSerializer.Serialize(message, WebSocketJsonOptions.BookingBroadcast);

            var bytes = Encoding.UTF8.GetBytes(json);
            var arraySegment = new ArraySegment<byte>(bytes);

            var activeConnections = _connections.Values
                .Where(c => c.Socket.State == WebSocketState.Open)
                .ToList();

            _logger.LogInformation(
                "[WebSocket] Broadcasting {Action} update. BookingId: {BookingId}. Total connections: {Total}, Active: {Active}, Message size: {Size} bytes",
                message.Action,
                message.BookingId,
                _connections.Count,
                activeConnections.Count,
                bytes.Length);

            if (activeConnections.Count == 0)
            {
                _logger.LogWarning("[WebSocket] No active connections to broadcast to");
                return;
            }

            var tasks = activeConnections.Select(async connection =>
            {
                try
                {
                    _logger.LogDebug("[WebSocket] Sending to connection {ConnectionId}", connection.Id);

                    await connection.Socket.SendAsync(
                        arraySegment,
                        WebSocketMessageType.Text,
                        true,
                        CancellationToken.None);

                    _logger.LogDebug("[WebSocket] Successfully sent to connection {ConnectionId}", connection.Id);
                }
                catch (Exception ex)
                {
                    _logger.LogError(ex, "[WebSocket] Error sending to connection {ConnectionId}", connection.Id);

                    // ��������� ������ �'�������
                    if (connection.Socket.State != WebSocketState.Open)
                    {
                        _connections.TryRemove(connection.Id, out _);
                        _logger.LogInformation("[WebSocket] Removed dead connection {ConnectionId}. State: {State}",
                            connection.Id,
                            connection.Socket.State);
                    }
                }
            });

            await Task.WhenAll(tasks);

            _logger.LogInformation("[WebSocket] Broadcast completed for {Action} update", message.Action);
        }
        public async Task SendBookingToMasterAsync(int masterId, BookingUpdateMessage message)
        {
            try
            {
                var json = JsonSerializer.Serialize(message, WebSocketJsonOptions.BookingBroadcast);
                
                var bytes = Encoding.UTF8.GetBytes(json);
                var arraySegment = new ArraySegment<byte>(bytes);
                
                // Находим соединения только этого мастера
                var masterConnections = _connections.Values
                    .Where(c => c.Socket.State == WebSocketState.Open && c.MasterId == masterId)
                    .ToList();
                
                _logger.LogInformation(
                    "[WebSocket] Sending {Action} update to Master {MasterId}. Active connections for this master: {Count}",
                    message.Action,
                    masterId,
                    masterConnections.Count);
                
                if (masterConnections.Count == 0)
                {
                    _logger.LogDebug("[WebSocket] Master {MasterId} has no active connections", masterId);
                    return;
                }
                
                // Отправляем всем устройствам этого мастера (телефон, планшет и т.д.)
                foreach (var connection in masterConnections)
                {
                    try
                    {
                        await connection.Socket.SendAsync(
                            arraySegment,
                            WebSocketMessageType.Text,
                            true,
                            CancellationToken.None);
                            
                        _logger.LogDebug("[WebSocket] Sent to master {MasterId} connection {ConnectionId}", 
                            masterId, connection.Id);
                    }
                    catch (Exception ex)
                    {
                        _logger.LogError(ex, "[WebSocket] Error sending to master {MasterId} connection {ConnectionId}", 
                            masterId, connection.Id);
                        
                        // Удаляем мёртвое соединение
                        if (connection.Socket.State != WebSocketState.Open)
                        {
                            _connections.TryRemove(connection.Id, out _);
                        }
                    }
                }
            }
            catch (Exception ex)
            {
                _logger.LogError(ex, "[WebSocket] Error in SendBookingToMasterAsync for master {MasterId}", masterId);
            }
        }
        public Task<int> GetConnectionCountAsync()
        {
            var activeCount = _connections.Values.Count(c => c.Socket.State == WebSocketState.Open);
            _logger.LogDebug("[WebSocket] Getting connection count. Total in dict: {DictCount}, Active: {ActiveCount}",
                _connections.Count,
                activeCount);
            return Task.FromResult(activeCount);
        }

        private class WebSocketConnection
        {
            public string Id { get; set; } = string.Empty;
            public WebSocket Socket { get; set; } = null!;
            public DateTime ConnectedAt { get; set; }
            public string? Token { get; set; }
            public int? MasterId { get; set; }
        }
    }

    public class BookingUpdateMessage
    {
        public string Action { get; set; } = string.Empty;
        public object? Booking { get; set; }
        public Guid? BookingId { get; set; }
        public DateTime Timestamp { get; set; } = DateTime.UtcNow;
    }

    internal static class WebSocketJsonOptions
    {
        public static readonly JsonSerializerOptions BookingBroadcast = new()
        {
            PropertyNamingPolicy = JsonNamingPolicy.CamelCase,
            ReferenceHandler = ReferenceHandler.IgnoreCycles
        };
    }
}