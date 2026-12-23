# WhatsApp Business Platform webhook

The backend exposes a Meta WhatsApp Cloud API webhook at:

```
GET  /api/whatsapp/webhook
POST /api/whatsapp/webhook
```

Full callback URL example: `https://<your-api-host>/api/whatsapp/webhook`.

## 1. Configure environment variables

Add these to `backend/.env`:

```env
# A random string you also enter as the Verify token in the App Dashboard.
WHATSAPP_WEBHOOK_VERIFY_TOKEN=replace-with-a-random-verify-token
# From App Dashboard > App settings > Basic > App secret.
WHATSAPP_APP_SECRET=your-meta-app-secret
```

Restart the backend after changing them. The webhook fails closed when either
value is missing.

## 2. Configure the webhook in Meta

1. Open **App Dashboard > WhatsApp > Configuration** (or **Use cases >
   Customize > Configuration** for apps created with the "Connect with
   customers through WhatsApp" use case).
2. Set **Callback URL** to `https://<your-api-host>/api/whatsapp/webhook`.
3. Set **Verify token** to the same value as
   `WHATSAPP_WEBHOOK_VERIFY_TOKEN`.
4. Click **Verify and save**.
5. Subscribe to the **messages** field (and any other fields you need).

## 3. How requests are handled

- **GET verification** — requires `hub.mode=subscribe` and a matching
  `hub.verify_token`, then echoes `hub.challenge` as `text/plain` with status
  `200`.
- **POST events** — verifies `X-Hub-Signature-256` using HMAC-SHA256 over the
  raw request body and `WHATSAPP_APP_SECRET`. Invalid or missing signatures
  receive `401`; if processing fails the route returns `500` so Meta retries.
  Valid events receive `200`.

Each change is stored in `WhatsAppWebhookEvent` with a hash so retried
deliveries are skipped.

### Incoming messages

Messages from users are stored in `WhatsAppInboundMessage` keyed by the
WhatsApp message ID (`wamid`). Both phone numbers (`from`) and business-scoped
user IDs (`fromUserId`) are captured; phone numbers may be absent for users
who only expose a username, so use `fromUserId`.

### Outgoing message statuses

Statuses are stored in `WhatsAppMessageStatus` with one record per
`(messageId, participantKey)` so group participants keep separate
progressions. Status updates only move forward:

```
sent -> delivered -> read -> played
```

Late or duplicate statuses never roll back the stored state. `failed` is
terminal and cannot be replaced by a late `sent`. A failure is only recorded
over a missing/`sent` state, never over `delivered`, `read`, or `played`.
Every applied transition is appended to `history`.
