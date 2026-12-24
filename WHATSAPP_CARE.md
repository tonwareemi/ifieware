# WhatsApp AI customer care & appointment reminders

WhatsApp runs as a separate, long-running service in
[`whatsapp-service/`](whatsapp-service) so it can stay connected to WhatsApp
24/7 on [Render](https://render.com). It owns the
[Baileys](https://baileys.wiki/quickstart) linked-device socket, OpenRouter
customer-care replies, and the 24-hour / 1-hour appointment reminders.

The main [`backend/`](backend) API does not connect to WhatsApp itself. It
calls the WhatsApp service over HTTP when it needs to send a message (for
example a booking verification code or a vendor alert), using
`WHATSAPP_SERVICE_URL` and `WHATSAPP_SERVICE_TOKEN`.

```
backend (main API) ──HTTP POST /send──▶ whatsapp-service (Render)
                                          ├─ Baileys socket ↔ WhatsApp
                                          ├─ OpenRouter AI + Markdown help guide
                                          └─ Reminder sweep (24h + 1h)
```

## What the WhatsApp service does

1. **Connects with Baileys.** On startup it opens the linked-device socket. If
   there is no saved session it prints a QR code in the Render logs. Scan it
   once from the WhatsApp account that should be the support/business number.
   If the session expires or is logged out (`401`), the service clears the
   saved auth state and reconnects to print a fresh QR code.
   On Render, Baileys credentials are stored in PostgreSQL via Prisma
   (`WHATSAPP_AUTH_STORAGE=auto` picks PostgreSQL when Render is detected) so
   the session survives restarts and redeploys even without a persistent disk.
   Locally the `wa_auth/` folder is used unless `WHATSAPP_AUTH_STORAGE=postgres`.
2. **Replies to clients and the owner with OpenRouter.** Incoming direct messages
   are stored in `WhatsAppInboundMessage` and handled by
   `whatsappAssistant.js`:
   - Informational questions about ifieware are answered dynamically by OpenRouter
     directly on WhatsApp.
   - For every message, relevant sections are retrieved from
     `knowledge/ifieware.md` (the Markdown help guide) and included in
     OpenRouter's prompt along with the matching client's profile and recent
     appointments (looked up by phone number; verification codes and internal
     payment secrets are never included).
   - Messages needing a human action get a "team will follow up" reply, and the
     server sends an "ACTION REQUIRED" WhatsApp message to the team number in
     `WHATSAPP_CARE_NOTIFY_NUMBER` with the client's details, the message, and
     the recommended action. This also happens when OpenRouter is unavailable or a
     client sends media the assistant cannot read.
   - Groups, status broadcasts, the account's own messages, reactions,
     stickers, and duplicates are ignored. Unreadable attachments are
     acknowledged and escalated.
   - If OpenRouter is missing or fails, the client only gets a short "notified our
     team" reply (no help-guide content or prompt details), and the team gets a
     high-priority WhatsApp escalation.
3. **Sends automatic appointment reminders.** Every minute
   (`WHATSAPP_REMINDER_SWEEP_MS`) the service checks scheduled appointments
   and sends WhatsApp reminders:
   - **24 hours before** the appointment start time.
   - **1 hour before** the appointment start time.

   Reminders go to the appointment phone number (falling back to the linked
   client's saved phone), and respect the vendor's `notifications.reminder24h`
   and `notifications.whatsappNotifications` settings. Each window is
   atomically claimed with `reminder24hWhatsAppSentAt` (WhatsApp 24h) or
   `reminder1hSentAt` (WhatsApp 1h) before sending, so restarts and overlapping
   runs cannot send duplicates; failed sends release the claim for retry. The
   main backend's email reminder uses `reminder24hSentAt`, so the two channels
   do not suppress each other. If the service was offline and an appointment is
   already inside the final hour, only the 1-hour reminder is sent (not both).
   The 24-hour email reminder is still sent by the main backend; WhatsApp
   reminders are sent only by this service.
4. **Sends messages requested by the main backend.** `POST /send` accepts
   `{ to, message }` (phone) or `{ chatId, message }` (Baileys JID) and is
   used for booking codes, vendor alerts, and manual reminders.

## Customer-care knowledge base

The assistant's source of truth is
[`whatsapp-service/knowledge/ifieware.md`](whatsapp-service/knowledge/ifieware.md),
a Markdown help guide. Edit that file to add or correct policies, fees,
booking/payment steps, troubleshooting answers, and other support content; no
code changes are needed.

- On each incoming message, `services/knowledgeBase.js` tokenizes the message
  and recent conversation history, scores the Markdown sections, and retrieves
  up to 6 relevant sections (capped at about 8,500 characters) for OpenRouter's
  system prompt.
- `{{FRONTEND_URL}}` in the Markdown is replaced with the configured
  `FRONTEND_URL`.
- The file is cached by modification time and reloaded when it changes. On
  Render, commit changes to the file and redeploy the service.
- To use a different Markdown file (for example outside the repo), set
  `WHATSAPP_KNOWLEDGE_FILE` (relative to `whatsapp-service/` unless absolute).
- If OpenRouter is unavailable, the client only receives a short "notified our
  team" message; the Markdown guide and AI instructions are never shown to the
  client. The team gets escalated on WhatsApp.
- Keep the file free of secrets, verification codes, or internal credentials.

## Deploying the WhatsApp service on Render

### Option A: Blueprint

The repository root contains [`render.yaml`](render.yaml). In Render, choose
**New → Blueprint**, select this repository, and fill in the prompted secrets:

- `DATABASE_URL` — PostgreSQL connection string used by Prisma for all
  WhatsApp messages and details. The Blueprint provisions a database and
  injects this automatically; for a manual service, provide the connection
  string from your Postgres provider.
- `FRONTEND_URL` — your deployed frontend URL.
- `OPENROUTER_API_KEY` — OpenRouter key from https://openrouter.ai/keys.
- `OPENROUTER_MODEL` — model slug, e.g. `openrouter/free` or a specific
  provider/model such as `openai/gpt-4o-mini`.

`WHATSAPP_SERVICE_TOKEN` is generated automatically by the Blueprint. You can
copy it from the Render service's **Environment** tab.

> The Blueprint uses the always-on `0.5c-512mb` plan. Render's free web plan
> spins down after 15 minutes without HTTP traffic, which disconnects the
> Baileys socket and pauses reminders. Use `free` only for occasional testing.

### Option B: Manual Web Service

Create a Render **Web Service** from this repository and set:

| Setting | Value |
| --- | --- |
| Root Directory | `whatsapp-service` |
| Runtime | Node |
| Build Command | `npm install && npm run db:prepare` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Instance Type | Always-on plan (e.g. `0.5c-512mb`) |

Environment variables (see `whatsapp-service/.env.example`):

```env
DATABASE_URL=...
FRONTEND_URL=https://your-frontend
WHATSAPP_SERVICE_TOKEN=your-long-random-secret
OPENROUTER_API_KEY=...
OPENROUTER_MODEL=openrouter/free
WHATSAPP_KNOWLEDGE_FILE=./knowledge/ifieware.md
WHATSAPP_CARE_NOTIFY_NUMBER=<team WhatsApp number with country code>
WHATSAPP_CARE_ENABLED=true
WHATSAPP_AUTH_STORAGE=auto
WHATSAPP_REMINDERS_ENABLED=true
WHATSAPP_REMINDER_SWEEP_MS=60000
```

`PORT` is set by Render automatically. Locally it defaults to `4000`.

### Link WhatsApp

1. The QR code is printed as ASCII in **Render → your service → Logs** on
   startup, but the easiest way to scan it is the built-in browser page:
   ```text
   https://<your-whatsapp-service>.onrender.com/link?token=<WHATSAPP_SERVICE_TOKEN>
   ```
2. That page draws the live WhatsApp QR code on an HTML `<canvas>` and polls
   for fresh QR codes automatically. Scan it with WhatsApp → **Linked devices**
   before it expires. When accepted, the page switches to a connected state.
3. The same link prints a fresh QR into the Render logs as well. Add
   `?format=json` to get the JSON response instead of the HTML page, optionally
   with `&waitMs=50000` (max `120000`). The page can also be opened with
   `Authorization: Bearer <WHATSAPP_SERVICE_TOKEN>` or the token as a query
   parameter.
4. Check `GET /status` with the Bearer token to confirm `connected: true`.

### Configure the main backend

Add to `backend/.env` (and to the backend hosting environment):

```env
WHATSAPP_SERVICE_URL=https://<your-whatsapp-service>.onrender.com
WHATSAPP_SERVICE_TOKEN=<same secret as the WhatsApp service>
```

The WhatsApp service also accepts the token as `x-service-token` or
`x-whatsapp-link-token` header, or `?token=` for `/link` and `/status`.

## WhatsApp service HTTP API

All endpoints except `/health` require the service token.

| Method | Path | Purpose |
| --- | --- | --- |
| `GET` | `/health` | Render health check; returns database and WhatsApp connection state. No token required. |
| `GET` | `/status` | Connection state, `authStorage` (`postgres` or `file`), linked number (masked), `careNotifyConfigured`, `careNotifyNumber` (masked), `careNotifyIsSelf`, and `lastTeamAlert`. |
| `GET` | `/link` | Browser page showing the live QR code on an HTML canvas; `?format=json` returns the old JSON response. |
| `GET` | `/link/qr` | Protected JSON with the current QR module matrix (`size` + `data`) used by the canvas page. |
| `POST` | `/send` | Send `{ to, message }` or `{ chatId, message }`. |
| `POST` | `/reminders/run` | Run the 24h + 1h reminder sweep immediately (requires connected WhatsApp). |
| `POST` | `/care/test-notification` | Send a test message to `WHATSAPP_CARE_NOTIFY_NUMBER` (requires connected WhatsApp). The response includes masked per-attempt diagnostics. |

## Local development

Run the WhatsApp service:

```bash
cd whatsapp-service
cp .env.example .env   # set DATABASE_URL, OPENROUTER_API_KEY, WHATSAPP_SERVICE_TOKEN
npm install
npm run db:prepare     # generate the Prisma client and apply migrations
npm start              # http://localhost:4000, prints QR code in terminal
```

Run the main backend in another terminal with `WHATSAPP_SERVICE_URL=http://localhost:4000`
and the same `WHATSAPP_SERVICE_TOKEN` in `backend/.env`:

```bash
cd backend
npm install
npm run dev            # http://localhost:3000
```

### Migrating existing WhatsApp data

If the service already has data in MongoDB, copy it into PostgreSQL once:

```bash
cd whatsapp-service
# Set DATABASE_URL in .env and point MONGODB_URI at the old MongoDB database.
npm run migrate:mongo
```

The script upserts users, clients, appointments, settings, Baileys auth state,
inbound messages, and care messages, and backfills the legacy 24-hour reminder
timestamp from `reminder24hSentAt`. It is idempotent and safe to re-run.

Note: the main backend currently uses MongoDB. If it writes the shared
appointments/clients/settings/users, migrate that service to PostgreSQL as well
(or re-run this migration after new bookings) so the WhatsApp service sees them.

Useful environment options for the WhatsApp service:

- `WHATSAPP_AUTH_STORAGE=auto|postgres|file` — where Baileys credentials are stored.
  `auto` uses PostgreSQL when `RENDER` or `VERCEL` is detected, otherwise files
  in `WA_AUTH_DIR`. Use `postgres` to store credentials in PostgreSQL outside
  those platforms, or `file` to keep the local `wa_auth` folder.
- `WHATSAPP_CARE_ENABLED=false` — disable automatic OpenRouter replies/escalations.
- `WHATSAPP_KNOWLEDGE_FILE=./knowledge/ifieware.md` — Markdown help guide the
  assistant retrieves answers from.
- `WHATSAPP_CARE_NOTIFY_NUMBER` — required team WhatsApp number (country code,
  e.g. `2348012345678`) that receives escalations when a client needs help.
  This must be set on the **WhatsApp service** (in `whatsapp-service/.env`
  locally or the Render service's Environment tab), not only on the main backend.
  Check `GET /status` for `careNotifyConfigured`, the masked number,
  `careNotifyIsSelf`, and `lastTeamAlert` to verify escalation delivery. If
  the team number is the same number linked to Baileys, messages are sent to
  your own "message yourself" chat automatically. You can also send a test
  message with:
  ```bash
  curl -X POST "https://<your-service>.onrender.com/care/test-notification?token=<WHATSAPP_SERVICE_TOKEN>"
  ```
- `WHATSAPP_REMINDERS_ENABLED=false` — disable the 24h/1h reminder scheduler.
- `OPENROUTER_API_BASE_URL`, `META_TIMEOUT_MS` — optional OpenRouter base URL
  and request timeout in milliseconds (defaults:
  `https://openrouter.ai/api/v1` and 25000).

## Notes on Vercel

The main `backend/` still includes a Vercel entrypoint (`backend/api/index.js`
and `backend/vercel.json`) for its HTTP API, but the WhatsApp service must run
on Render (or another always-on host). Serverless functions freeze after a
request and cannot keep a Baileys socket connected or run reminder timers.
