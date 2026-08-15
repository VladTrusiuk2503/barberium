FROM mcr.microsoft.com/dotnet/sdk:9.0 AS build
WORKDIR /src

COPY server.csproj .
RUN dotnet restore

COPY . .
RUN dotnet publish -c Release -o /app/publish

FROM mcr.microsoft.com/dotnet/aspnet:9.0 AS runtime
WORKDIR /app

COPY --from=build /app/publish .

ENV ASPNETCORE_URLS=http://+:${PORT:-5000}
ENV ApiBaseUrl=https://api.barberium.app
ENV Uploads__Root=/app/uploads

RUN mkdir -p /app/uploads/avatars /app/uploads/logos /app/uploads/clients /app/uploads/qrcodes
VOLUME ["/app/uploads"]

EXPOSE ${PORT:-5000}

ENTRYPOINT ["dotnet", "server.dll"]