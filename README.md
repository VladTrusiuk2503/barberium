# Barberium

Full-stack SaaS for barbershops: online booking, schedule, clients, payments, and shop admin — built solo as a production product.

> **Portfolio status:** no longer commercially operated. This repository is a clean public snapshot of the codebase for portfolio and freelance work.

## Stack

| Layer | Tech |
| --- | --- |
| Frontend | React 19, TypeScript, Vite |
| Backend | ASP.NET Core 9, EF Core, PostgreSQL |
| Payments | Stripe (client payments / deposits), Paddle (subscriptions) |
| Other | JWT auth, Web Push (VAPID), Resend email, QR login, PWA |

## What it includes

- Public online booking pages (barber, service, time)
- Shop admin: calendar, clients, services, staff, locations
- Multi-location support
- Subscription billing and Stripe card flows
- Marketing/static pages + SPA app shell
- Demo seed mode for local exploration

## Screenshots & demos

See [`barberium_assets/`](barberium_assets/) for UI screenshots and short demo videos.

## Local setup (high level)

### Backend

1. Use .NET 9 SDK and PostgreSQL.
2. Copy secrets into ignored local config (e.g. `appsettings.Development.json`) — do not commit keys.
3. Set connection string and any Stripe/Paddle/Resend/VAPID values you need.
4. From `server/`: `dotnet restore` then `dotnet run`.

### Frontend

1. From `client/`: `npm install`
2. Copy `.env.example` → `.env` and point `VITE_API_URL` at your API.
3. `npm run dev`

Exact ports and connection details depend on your local machine. Treat this as a reference implementation, not a hosted service.

## Project layout

```
client/             React app + static marketing pages
server/             ASP.NET Core API
barberium_assets/   Screenshots and demo clips
scripts/            Helper scripts
render.yaml         Example static hosting blueprint (historical)
```

## License

All rights reserved unless otherwise noted. Contact the author for reuse or freelance work.
