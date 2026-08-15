import type { Booking } from '../components/types';

export type WebSocketAction = 'created' | 'updated' | 'status_changed' | 'deleted';

export interface WebSocketMessage {
  action: WebSocketAction;
  booking?: Booking;
  bookingId?: number | string;
  timestamp: string;
}

type MessageCallback = (message: WebSocketMessage) => void;

class WebSocketClient {
  private socket: WebSocket | null = null;
  private messageCallbacks: MessageCallback[] = [];
  private reconnectAttempts = 0;
  private maxReconnectAttempts = 5;
  private reconnectDelay = 3000;
  private url: string;

  private reconnectTimer: number | null = null;
  private initTimeout: number | null = null;
  private tokenCheckInterval: number | null = null;

  public isManuallyDisconnected = false;
  private isConnecting = false;
  private isConnectedFlag = false;

  private role: 'admin' | 'master' | null = null;
  private connectionPromise: Promise<void> | null = null;
  private connectionResolver: (() => void) | null = null;
  private isInitialized = false;

  constructor() {
    const apiUrl = import.meta.env.VITE_API_URL || window.location.origin;
    const apiHost = apiUrl.replace(/^https?:\/\//, '').replace(/\/$/, '');
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    this.url = `${protocol}//${apiHost}/ws/bookings`;
    this.detectRole();
    this.setupSleepDetection();
    this.setupNetworkListeners();
  }

  public init(): void {
    if (this.isInitialized) return;
    this.isInitialized = true;
    this.waitForTokenAndConnect();
  }

  private waitForTokenAndConnect(): void {
    let attempts = 0;
    const maxAttempts = 20;

    this.tokenCheckInterval = window.setInterval(() => {
      attempts++;
      const token = this.getToken();

      if (token && !this.isManuallyDisconnected) {
        this.clearTokenCheck();
        this.connect();
      } else if (attempts >= maxAttempts) {
        this.clearTokenCheck();
      }
    }, 500);
  }

  private clearTokenCheck(): void {
    if (this.tokenCheckInterval) {
      clearInterval(this.tokenCheckInterval);
      this.tokenCheckInterval = null;
    }
  }

  private setupSleepDetection(): void {
    document.addEventListener('visibilitychange', () => {
      if (document.hidden || this.isManuallyDisconnected) return;
      const token = this.getToken();
      if (!token) return;
      if (!this.isConnectedFlag || this.socket?.readyState !== WebSocket.OPEN) {
        this.reconnect();
      }
    });

    window.addEventListener('focus', () => {
      if (document.hidden || this.isManuallyDisconnected) return;
      const token = this.getToken();
      if (!token) return;
      if (!this.isConnectedFlag || this.socket?.readyState !== WebSocket.OPEN) {
        this.reconnect();
      }
    });
  }

  private setupNetworkListeners(): void {
    window.addEventListener('online', () => {
      if (!this.isManuallyDisconnected && this.getToken()) {
        setTimeout(() => this.reconnect(), 500);
      }
    });
  }

  public setRole(role: 'admin' | 'master' | null): void {
    this.role = role;
    if (!this.isManuallyDisconnected && this.getToken()) {
      this.reconnect();
    }
  }

  private detectRole(): void {
    const currentPath = window.location.pathname;
    if (currentPath.startsWith('/master')) {
      this.role = 'master';
    } else if (localStorage.getItem('accessToken')) {
      this.role = 'admin';
    } else if (localStorage.getItem('masterToken')) {
      this.role = 'master';
    } else {
      this.role = null;
    }
  }

  private getToken(): string | null {
    return this.role === 'master'
      ? localStorage.getItem('masterToken')
      : localStorage.getItem('accessToken');
  }

  public async ensureConnection(): Promise<void> {
    if (this.isManuallyDisconnected) return;
    const token = this.getToken();
    if (!token) return;
    if (this.isConnectedFlag && this.socket?.readyState === WebSocket.OPEN) return;
    if (this.isConnecting && this.connectionPromise) return this.connectionPromise;
    return this.connect();
  }

  public async connect(): Promise<void> {
    if (this.isManuallyDisconnected || this.isConnecting) {
      return this.connectionPromise ?? undefined;
    }

    const token = this.getToken();
    if (!token) return;

    if (this.socket) this.cleanupConnection(false);

    this.isConnecting = true;
    this.connectionPromise = new Promise((resolve) => {
      this.connectionResolver = resolve;
    });

    try {
      this.socket = new WebSocket(`${this.url}?token=${encodeURIComponent(token)}`);
      this.setupTimeouts();
      this.setupEventHandlers();
    } catch {
      this.cleanupConnection(true);
    }
  }

  private setupTimeouts(): void {
    if (this.initTimeout) clearTimeout(this.initTimeout);
    this.initTimeout = window.setTimeout(() => {
      if (this.isConnecting) this.cleanupConnection(true);
    }, 10000);
  }

  private setupEventHandlers(): void {
    if (!this.socket) return;

    this.socket.onopen = () => {
      if (this.initTimeout) { clearTimeout(this.initTimeout); this.initTimeout = null; }
      this.isConnectedFlag = true;
      this.isConnecting = false;
      this.reconnectAttempts = 0;
      this.resolveConnection();
    };

    this.socket.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data.type === 'pong') return;
        this.messageCallbacks.forEach((cb) => cb(data as WebSocketMessage));
      } catch { /* ignore parse errors */ }
    };

    this.socket.onclose = (event) => {
      if (this.initTimeout) { clearTimeout(this.initTimeout); this.initTimeout = null; }
      this.isConnectedFlag = false;
      this.isConnecting = false;
      this.resolveConnection();

      if (this.isManuallyDisconnected || event.code === 1000) return;
      if (this.getToken() && navigator.onLine) this.scheduleReconnect();
    };

    this.socket.onerror = () => { /* errors surface via onclose */ };
  }

  private resolveConnection(): void {
    if (this.connectionResolver) {
      this.connectionResolver();
      this.connectionResolver = null;
    }
    this.connectionPromise = null;
  }

  private cleanupConnection(shouldReconnect: boolean = true): void {
    this.isConnecting = false;
    this.isConnectedFlag = false;

    if (this.socket) {
      const s = this.socket;
      this.socket = null;
      s.onopen = s.onclose = s.onerror = s.onmessage = null;
      try {
        if (s.readyState === WebSocket.OPEN || s.readyState === WebSocket.CONNECTING) {
          s.close(1000, 'Cleanup');
        }
      } catch { /* ignore */ }
    }

    this.resolveConnection();

    if (shouldReconnect && !this.isManuallyDisconnected && this.getToken()) {
      this.scheduleReconnect();
    }
  }

  private scheduleReconnect(): void {
    if (this.isManuallyDisconnected) return;
    if (this.reconnectTimer) clearTimeout(this.reconnectTimer);

    if (this.reconnectAttempts >= this.maxReconnectAttempts) {
      this.reconnectAttempts = 0;
      return;
    }

    const delay = this.reconnectDelay * (this.reconnectAttempts + 1);
    this.reconnectTimer = window.setTimeout(() => {
      this.reconnectTimer = null;
      this.reconnectAttempts++;
      this.connect();
    }, delay);
  }

  public reconnect(): void {
    this.isManuallyDisconnected = false;

    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.initTimeout) { clearTimeout(this.initTimeout); this.initTimeout = null; }

    if (this.socket) {
      try { this.socket.close(1000, 'Reconnect'); } catch { /* ignore */ }
      this.socket = null;
    }

    this.isConnectedFlag = false;
    this.isConnecting = false;
    this.reconnectAttempts = 0;
    this.resolveConnection();

    setTimeout(() => { if (this.getToken()) this.connect(); }, 100);
  }

  public reset(): void {
    this.isManuallyDisconnected = false;
    this.reconnectAttempts = 0;
    this.isConnecting = false;
    this.isConnectedFlag = false;

    this.clearTokenCheck();
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.initTimeout) { clearTimeout(this.initTimeout); this.initTimeout = null; }

    if (this.socket) {
      try { this.socket.close(1000, 'Reset'); } catch { /* ignore */ }
      this.socket = null;
    }

    this.resolveConnection();
    setTimeout(() => { if (this.getToken() && !this.isManuallyDisconnected) this.connect(); }, 100);
  }

  public disconnect(): void {
    this.isManuallyDisconnected = true;

    this.clearTokenCheck();
    if (this.reconnectTimer) { clearTimeout(this.reconnectTimer); this.reconnectTimer = null; }
    if (this.initTimeout) { clearTimeout(this.initTimeout); this.initTimeout = null; }

    if (this.socket) {
      try { this.socket.close(1000, 'Manual disconnect'); } catch { /* ignore */ }
      this.socket = null;
    }

    this.isConnectedFlag = false;
    this.isConnecting = false;
    this.reconnectAttempts = 0;
    this.resolveConnection();
  }

  public subscribe(callback: MessageCallback): () => void {
    this.messageCallbacks.push(callback);
    return () => {
      this.messageCallbacks = this.messageCallbacks.filter((cb) => cb !== callback);
    };
  }

  public isConnected(): boolean {
    return this.isConnectedFlag && this.socket?.readyState === WebSocket.OPEN;
  }

  public isConnectingState(): boolean { return this.isConnecting; }
  public isDisconnectingState(): boolean { return this.isManuallyDisconnected; }
}

export const websocketClient = new WebSocketClient();
