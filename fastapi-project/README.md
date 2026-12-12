# IPL Auction API

FastAPI backend for the IPL cricket auction app: admin auth, team and player management, Excel import, configurable private auction rooms, real-time bidding over WebSockets, server-side countdown and settlement, squads, playing XI selection and public results. MongoDB (PyMongo async) is the single source of truth.

The React frontend lives in `../frontend` (see its README).

## Project structure

```
fastapi-project/
├── compose.yaml                  # MongoDB (replica set), S3 storage (SeaweedFS), Loki, Grafana
├── pyproject.toml / uv.lock      # Dependencies (uv), ruff config, `backend` + `create-admin` scripts
├── .env.example                  # Every setting the app reads
└── src/backend/
    ├── main.py                   # App factory: lifespan, routers, CORS, health endpoint
    ├── cli.py                    # `uv run create-admin`
    ├── core/                     # config, database + indexes, transactions, security (JWT, Argon2id),
    │                             # error handling, pagination, rate limiting, shared enums
    ├── modules/
    │   ├── auth/                 # login / refresh / logout / me
    │   ├── dashboard/            # admin summary
    │   ├── uploads/              # image upload to S3
    │   ├── teams/  players/      # master data CRUD
    │   ├── imports/              # Excel template, preview, confirm
    │   ├── auction_rooms/        # rooms, room teams/players, ordering, invites, lifecycle
    │   ├── participants/         # joining, roles, approvals, RoomActor permissions
    │   ├── auction/              # state, bidding, timer, settlement, events (outbox), queries
    │   ├── squads/  lineups/     # team squads, playing XI + impact player
    │   └── public_results/       # read-only results for completed auctions
    ├── websocket/                # connection manager, event → message mapping, handlers
    ├── workers/auction_recovery.py  # timer settlement loop, restart recovery, outbox republisher
    └── utils/                    # excel, storage, validators, formatting
```

Each module keeps routes (`router.py`), business logic (`service.py`) and Pydantic schemas (`schemas.py`) separate.

## Prerequisites

- Python 3.12 and [uv](https://docs.astral.sh/uv/)
- Docker + Docker Compose

## Setup

1. **Create `.env`**

   ```bash
   cp .env.example .env
   python -c "import secrets; print(secrets.token_urlsafe(48))"   # paste into JWT_SECRET
   ```

   | Variable | Description |
   |---|---|
   | `APP_HOST`, `APP_PORT` | Where uvicorn binds (default `0.0.0.0:8000`) |
   | `CORS_ORIGINS` | Comma-separated browser origins allowed to call the API |
   | `MONGO_INITDB_ROOT_USERNAME` / `_PASSWORD` / `MONGO_INITDB_DATABASE` | Used by compose to initialise the MongoDB container |
   | `MONGODB_URL` | Connection string the app uses, e.g. `mongodb://mongo:changeme@localhost:27018/?authSource=admin&directConnection=true` |
   | `MONGODB_DB_NAME` | Database name (default `auction`) |
   | `JWT_SECRET` | **Required.** At least 32 random characters; signs tokens and invite links |
   | `JWT_ACCESS_TTL_MINUTES`, `JWT_REFRESH_TTL_DAYS` | Token lifetimes (default 15 minutes / 7 days) |
   | `COOKIE_SECURE` | `true` behind HTTPS so the refresh cookie is `Secure` |
   | `S3_ENDPOINT_URL`, `S3_ACCESS_KEY`, `S3_SECRET_KEY`, `S3_REGION`, `S3_BUCKET` | S3-compatible storage for player/team images |
   | `S3_PUBLIC_BASE_URL` | Base URL browsers use to load images (`{base}/{bucket}/images/...`) |
   | `LOG_LEVEL`, `LOKI_URL` | Logging |
   | `ADMIN_EMAIL`, `ADMIN_PASSWORD` | Admin account that `uv run db-seed` creates (prompted for when blank) |
   | `FRONTEND_BASE_URL`, `PASSWORD_RESET_TTL_MINUTES` | Origin used in password-reset links, and how long a link stays valid (default 30) |
   | `SMTP_HOST`, `SMTP_PORT`, `SMTP_USERNAME`, `SMTP_PASSWORD`, `SMTP_FROM_EMAIL`, `SMTP_FROM_NAME` | Outgoing mail. For Gmail use `smtp.gmail.com` / `587` and a Google App Password |
   | `GRAFANA_ADMIN_USER`, `GRAFANA_ADMIN_PASSWORD` | Grafana login (seeded on first start) |

   Image upload is disabled (HTTP 503) if the S3 settings are missing; image URLs can still be pasted.

2. **Start infrastructure**

   ```bash
   docker compose up -d
   ```

   - MongoDB runs on host port **27018** as a single-node replica set (`rs0`). Transactions require a replica set; the healthcheck initiates it on first start. A standalone MongoDB will not work.
   - SeaweedFS serves S3 on **9000**. Its anonymous identity is read-only, so uploaded images are publicly viewable.
   - Grafana: http://localhost:3000, query `{service="backend"}` in Explore.

3. **Install dependencies and seed the admin**

   ```bash
   uv sync                                       # installs all Python dependencies into .venv
   # Put ADMIN_EMAIL and ADMIN_PASSWORD (min 8 chars) in .env, then:
   uv run db-seed
   # Without them it prompts; --email / --password override .env
   ```

   `db-seed` creates the indexes and the admin account, signed in with the email. It is safe to run again: an existing admin with that email gets the new password (and is signed out everywhere). `create-admin --username ...` still works for a username-only admin, but that admin cannot use "forgot password".

4. **Run**

   ```bash
   uv run backend                                   # uses APP_HOST / APP_PORT
   uv run uvicorn backend.main:app --reload --port 8000   # dev with auto-reload
   ```

   OpenAPI docs: http://localhost:8000/docs. Health: `GET /api/v1/health`.

## API overview

All routes are under `/api/v1`. Errors always look like `{"error": {"code", "message", "details"}}`.

| Area | Routes |
|---|---|
| Auth | `POST /auth/login`, `/auth/refresh` (httpOnly cookie), `/auth/logout`, `GET /auth/me`, `POST /auth/forgot-password`, `POST /auth/reset-password` |
| Teams | `POST/GET /teams`, `GET/PATCH/DELETE /teams/{id}` (search, `is_active`, sort, pagination) |
| Players | `POST/GET /players`, `GET/PATCH/DELETE /players/{id}`, `GET /players/options` |
| Import | `GET /players/template`, `POST /players/import/preview` (xlsx), `POST /players/import/confirm` |
| Rooms | `POST/GET /auction-rooms`, `GET/PATCH/DELETE /auction-rooms/{id}`, `/teams`, `/players`, `PUT /players/order`, `/invites`, `/invites/rotate`, `/open`, `/cancel` |
| Joining | `GET /auction-rooms/lookup/{code}`, `POST /auction-rooms/{id}/join`, `/leave`, `GET/PATCH/DELETE .../participants` |
| Auction | `GET /state`, `POST /start /pause /resume /complete /next-player /bid /settle`, `GET /bids /sold /unsold /upcoming /leaderboard /events`, `POST /players/{id}/withdraw`, `/players/requeue-unsold` |
| Squads & lineups | `GET .../teams/{team_id}/squad`, `GET/PUT .../lineup`, `POST .../lineup/submit /lock /reopen` |
| Public | `GET /public/auction-rooms/{id}`, `/teams`, `/teams/{team_id}`, `/leaderboard` (completed rooms only) |
| Uploads, dashboard | `POST /uploads/images`, `GET /dashboard/summary` |

Room-scoped routes accept either an admin `Authorization: Bearer` token or a participant's `X-Participant-Token`.

### Roles and access

- **Admin** (JWT): everything, including controlling any auction.
- **Auctioneer**: joins with the auctioneer invite link; starts, pauses, resumes, advances, sells, completes.
- **Team manager**: bids only for their own team; joins with a team invite link (pre-approved) or by picking a team (needs approval if the room requires it).
- **Spectator**: read-only.

Private rooms store only an Argon2 hash of the room secret. Invite links are HMAC-signed and can be rotated. Participant session tokens are random, stored as SHA-256 hashes, and returned only once at join time.

### WebSocket protocol — `/ws/auction/{room_id}`

1. Connect, then send `{"type": "join_room", "participant_token": "..."}` (or `"access_token"` for admins) within 10 seconds.
2. The server replies with a full `auction_state` snapshot (also after every reconnect or `request_state`).
3. Client events: `place_bid {amount, room_player_id, request_id}`, `request_state`, `ping`, `leave_room`, and for controllers `auctioneer_start`, `auctioneer_next_player`, `auctioneer_pause`, `auctioneer_resume`, `auctioneer_settle`, `auctioneer_complete`.
4. Server events: `auction_state`, `player_announced`, `bid_accepted`, `bid_rejected`, `timer_updated`, `player_sold`, `player_unsold`, `team_updated`, `leaderboard_updated`, `auction_paused`, `auction_resumed`, `auction_completed`, `participant_updated`, `error`, `pong`.

Every broadcast carries `event_id`, `version` and `server_time` so clients can drop duplicates and stale messages and correct for clock skew. Duplicate `request_id`s from a connection are ignored.

## How auction correctness is guaranteed

- **Money** is stored as integer rupees everywhere.
- **Every state change** (bid, next player, pause/resume, settlement, completion) runs in a MongoDB transaction and updates `auction_state` only if its `version` still matches. Simultaneous bids therefore cannot both win: the loser is retried against the new state and rejected with a clear reason. Bid sequence numbers are unique per player.
- **Bid validation** (server-side only): auction live, a current player, timer not expired, approved manager of a team in the room, not already leading, at least base price / current bid + increment and aligned to the increment, within purse, squad not full, overseas limit, and enough purse left to buy the remaining minimum squad at the cheapest pending base price.
- **Timer**: each player has a persisted absolute `timer_deadline_at`, reset on every accepted bid. A background loop settles expired players (sold to the top bidder, or unsold), idempotently. Frontend timers are display-only.
- **Restart recovery**: on startup, live players whose deadline passed while the server was down get a fresh countdown rather than being settled while nobody could bid.
- **Outbox**: every change writes an `auction_events` document in the same transaction. It is broadcast immediately and marked published; a background loop republishes anything left unpublished (e.g. after a crash).

## Deployment

1. **MongoDB**: a replica set or sharded cluster (MongoDB Atlas works). Point `MONGODB_URL` at it and drop `directConnection=true` for multi-member sets.
2. **Secrets**: set a strong `JWT_SECRET`, real S3 credentials and `COOKIE_SECURE=true`; never commit `.env`.
3. **Process**: run one API instance, e.g. `uv run uvicorn backend.main:app --host 0.0.0.0 --port 8000 --proxy-headers`. WebSocket fan-out is in-process; auction state stays correct across several instances (transactions + versions), but clients only receive broadcasts from the instance they are connected to. Run multiple instances only after adding a shared pub/sub (e.g. Redis) to `websocket/manager.py`.
4. **Reverse proxy**: serve the built frontend (`npm run build` → `dist/`) and proxy `/api` and `/ws` (with WebSocket upgrade) to the API on the same origin, so the refresh cookie and WebSockets work without CORS. Example nginx:

   ```nginx
   location /api/ { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $remote_addr; proxy_set_header X-Forwarded-Proto $scheme; }
   location /ws/  { proxy_pass http://127.0.0.1:8000; proxy_http_version 1.1; proxy_set_header Upgrade $http_upgrade; proxy_set_header Connection "upgrade"; proxy_read_timeout 3600s; }
   location /     { root /srv/auction/dist; try_files $uri /index.html; }
   ```

5. **Images**: any S3-compatible service; set `S3_PUBLIC_BASE_URL` to the public endpoint (or CDN) that serves the bucket.

## Verification

There are no unit tests by design. The app was verified with end-to-end API and WebSocket walkthroughs plus browser tests in Chrome covering auth, CRUD, Excel import, joining and roles, simultaneous bids, purse, overseas and minimum-squad rules, pause/resume, timer settlement, restart recovery, reconnection, lineups, public results, and phone, tablet and desktop layouts in light and dark themes.

## Linting / formatting

```bash
uv run ruff check --fix
uv run ruff format
uv run pre-commit install   # run both on every commit
```
