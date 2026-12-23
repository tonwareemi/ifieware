# WhatsApp AI customer care

The backend uses [Baileys](https://baileys.wiki/quickstart) (a WhatsApp
linked-device socket) for both receiving and sending WhatsApp messages, and
Google Gemini for customer-care replies. No external WhatsApp API setup or
developer account is needed.

## How it works

1. On startup the server connects the Baileys socket in `backend/services/whatsapp.js`.
   If no session exists in `WA_AUTH_DIR` (default `backend/wa_auth`), a QR code
   is printed in the terminal. Scan it once from the WhatsApp account that
   should be the support/business number; credentials are saved for reconnects.
   If the saved session expires or is logged out (`401`), the server clears the
   invalid session and reconnects to print a fresh QR code.
2. Incoming direct messages are captured by the Baileys `messages.upsert` event,
   stored in `WhatsAppInboundMessage`, and passed to the assistant. Groups,
   status broadcasts, and the account's own messages are ignored.
3. Gemini receives app knowledge plus the matching client's profile and recent
   appointments (looked up by phone number; verification codes and internal
   payment secrets are never included).
4. Informational questions about ifieware are answered directly to the client
   on WhatsApp.
5. Messages that require a real action or investigation get a "team will follow
   up" reply to the client and an escalation WhatsApp message to
   `WHATSAPP_CARE_NOTIFY_NUMBER` with the client's name, number/chat ID,
   message, recommended action, and the reply that was sent.
6. Unreadable attachments (for example an audio note or uncaptioned image) are
   acknowledged and escalated. Reactions, stickers, and system messages are
   ignored. Duplicate deliveries are ignored, and conversation history is kept
   in `WhatsAppCareMessage`.

## Environment variables

Add to `backend/.env`:

```env
# Baileys session directory
WA_AUTH_DIR=./wa_auth

# Google Gemini (https://aistudio.google.com/apikey)
GEMINI_API_KEY=your-gemini-api-key
GEMINI_MODEL=gemini-2.5-flash
# Optional: override the Gemini API base URL or timeout (ms)
# GEMINI_API_BASE_URL=https://generativelanguage.googleapis.com/v1beta
# GEMINI_TIMEOUT_MS=25000

# Receives "action required" escalation messages (digits + country code).
WHATSAPP_CARE_NOTIFY_NUMBER=2348162191284
# Set to false to turn off automatic AI replies and escalations.
WHATSAPP_CARE_ENABLED=true
```

Client replies and owner escalations both go through the linked Baileys
account. If Gemini is missing or fails, the client receives a fallback
"passed to our team" reply and the owner receives a high-priority escalation.
