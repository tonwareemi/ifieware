# WhatsApp AI customer care & appointment reminders

WhatsApp runs as a separate, long-running service in
[`whatsapp-service/`](whatsapp-service) so it can stay connected to WhatsApp
24/7 on [Render](https://render.com). It owns the
[Baileys](https://baileys.wiki/quickstart) linked-device socket, Google Gemini
customer-care replies, and the 24-hour / 1-hour appointment reminders.

The main [`backend/`](backend) API does not connect to WhatsApp itself. It
calls the WhatsApp service over HTTP when it needs to send a message (for
example a booking verification code or a vendor alert), using
`WHATSAPP_SERVICE_URL` and `WHATSAPP_SERVICE_TOKEN`.

```
backend (main API) ──HTTP POST /send──▶ whatsapp-service (Render)
                                          ├─ Baileys socket ↔ WhatsApp
                                          ├─ Gemini AI customer care
                                          └─ Reminder sweep (24h + 1h)
```

## What the WhatsApp service does

1. **Connects with Baileys.** On startup it opens the linked-device socket. If
   there is no saved session it prints a QR code in the Render logs. Scan it
   once from the WhatsApp account that should be the support/business number.
   If the session expires or is logged out (`401`), the service clears the
   saved auth state and reconnects to print a fresh QR code.
   On Render, credentials are stored in MongoDB (`WHATSAPP_AUTH_STORAGE=auto`
   picks MongoDB when Render is detected) so the session survives restarts and
   redeploys even without a persistent disk. Locally the `wa_auth/` folder is
   used instead.
2. **Replies to clients and the owner with Gemini.** Incoming direct messages
   are stored in `WhatsAppInboundMessage` and handled by
   `whatsappAssistant.js`:
   - Informational questions about ifieware are answered directly on WhatsApp.
   - Messages needing a human action get a "team will follow up" reply, and an
     escalation WhatsApp message is sent to `WHATSAPP_CARE_NOTIFY_NUMBER` with
     the client's details, the message, and the recommended action.
   - Gemini receives app knowledge plus the matching client's profile and
     recent appointments (looked up by phone number; verification codes and
     internal payment secrets are never included).
   - Groups, status broadcasts, the account's own messages, reactions,
     stickers, and duplicates are ignored. Unreadable attachments are
     acknowledged and escalated.
   - If Gemini is missing or fails, the client gets a fallback "passed to our
     team" reply and the owner gets a high-priority escalation.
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

## Deploying the WhatsApp service on Render

### Option A: Blueprint

The repository root contains [`render.yaml`](render.yaml). In Render, choose
**New → Blueprint**, select this repository, and fill in the prompted secrets:

- `MONGODB_URI` — same MongoDB database as the main backend.
- `FRONTEND_URL` — your deployed frontend URL.
- `GEMINI_API_KEY` — Google Gemini key from https://aistudio.google.com/apikey.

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
| Build Command | `npm install` |
| Start Command | `npm start` |
| Health Check Path | `/health` |
| Instance Type | Always-on plan (e.g. `0.5c-512mb`) |

Environment variables (see `whatsapp-service/.env.example`):

```env
MONGODB_URI=...
FRONTEND_URL=https://your-frontend
WHATSAPP_SERVICE_TOKEN=your-long-random-secret
GEMINI_API_KEY=...
GEMINI_MODEL=gemini-2.5-flash
WHATSAPP_CARE_NOTIFY_NUMBER=2348162191284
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
| `GET` | `/health` | Render health check. |
| `GET` | `/status` | Connection state and `authStorage` (`mongodb` or `file`). |
| `GET` | `/link` | Browser page showing the live QR code on an HTML canvas; `?format=json` returns the old JSON response. |
| `GET` | `/link/qr` | Protected JSON with the current QR module matrix (`size` + `data`) used by the canvas page. |
| `POST` | `/send` | Send `{ to, message }` or `{ chatId, message }`. |
| `POST` | `/reminders/run` | Run the 24h + 1h reminder sweep immediately (requires connected WhatsApp). |

## Local development

Run the WhatsApp service:

```bash
cd whatsapp-service
cp .env.example .env   # set MONGODB_URI, GEMINI_API_KEY, WHATSAPP_SERVICE_TOKEN
npm install
npm start              # http://localhost:4000, prints QR code in terminal
```

Run the main backend in another terminal with `WHATSAPP_SERVICE_URL=http://localhost:4000`
and the same `WHATSAPP_SERVICE_TOKEN` in `backend/.env`:

```bash
cd backend
npm install
npm run dev            # http://localhost:3000
```

Useful environment options for the WhatsApp service:

- `WHATSAPP_AUTH_STORAGE=auto|mongo|file` — where Baileys credentials are stored.
  `auto` uses MongoDB when `RENDER` is set, otherwise files in `WA_AUTH_DIR`.
- `WHATSAPP_CARE_ENABLED=false` — disable automatic Gemini replies/escalations.
- `WHATSAPP_REMINDERS_ENABLED=false` — disable the 24h/1h reminder scheduler.
- `GEMINI_API_BASE_URL`, `GEMINI_TIMEOUT_MS` — optional Gemini overrides.

## Notes on Vercel

The main `backend/` still includes a Vercel entrypoint (`backend/api/index.js`
and `backend/vercel.json`) for its HTTP API, but the WhatsApp service must run
on Render (or another always-on host). Serverless functions freeze after a
request and cannot keep a Baileys socket connected or run reminder timers.
