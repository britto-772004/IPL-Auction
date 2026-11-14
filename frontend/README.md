# IPL Auction — Frontend

React 19 + TypeScript + Vite, styled with Tailwind CSS 4 and shadcn/ui (Base UI). Server state uses TanStack Query, shared client state uses Zustand, and forms use React Hook Form + Zod. Live updates arrive over the backend WebSocket.

## Run locally

The backend must be running on `http://localhost:8000` (see `../fastapi-project/README.md`).

```bash
npm install
npm run dev          # http://localhost:5173
```

The Vite dev server proxies `/api` and `/ws` to the backend, so the browser talks to a single origin.

| Variable (`.env.local`) | Purpose |
|---|---|
| `VITE_DEV_API_TARGET` | Backend URL for the dev proxy (default `http://localhost:8000`) |
| `VITE_API_BASE_URL` | Override the API base (default same-origin `/api/v1`) |
| `VITE_WS_BASE_URL` | Override the WebSocket base, e.g. `wss://api.example.com` (default same origin) |

## Build

```bash
npm run build        # type-check + production bundle in dist/
npm run lint
```

Serve `dist/` from the same origin that proxies `/api` and `/ws` to the backend (see the backend README's deployment section). Routes are client-side, so unknown paths must fall back to `index.html`.

## Structure

```
src/
├── app/                  router (lazy routes), providers, query client
├── components/
│   ├── ui/               shadcn/ui primitives
│   ├── layout/           admin shell (sidebar + mobile bottom nav), public shell
│   ├── navigation/ theme/ shared/   nav, theme toggle, shared widgets (MoneyInput, states, badges…)
├── modules/
│   ├── auth/ dashboard/ teams/ players/ excel-import/
│   ├── auction-rooms/    rooms list, create, room console tabs, join page
│   ├── live-auction/     page, components, hooks, socket service, Zustand store, voice/
│   ├── squads/ lineups/ leaderboard/ public-results/
├── hooks/  lib/  stores/  types/
```

## Notes

- **Who can do what**: admins sign in at `/login`. Everyone else joins through `/join/{roomCode}` (with the room secret, or an invite link that presets role and team) and gets a room session token stored in this browser.
- **Live auction** (`/auction/{roomId}`): the server owns the timer. The countdown is drawn from the persisted deadline and corrected for clock skew. Messages carry event IDs and versions, so duplicates and stale updates are ignored. The client reconnects with backoff and re-syncs the full state.
- **Voice announcements** use the browser Speech Synthesis API. They are queued, never interrupt each other, collapse rapid bids, and need one tap to start (browser autoplay rules). Voice, speed, volume and on/off are saved per browser.
- **Theme** (light, dark or system) is saved only in this browser's `localStorage`.
- Amounts are integer rupees. The money input converts "1.25 Cr" or "75 L" exactly, without floating-point maths.
