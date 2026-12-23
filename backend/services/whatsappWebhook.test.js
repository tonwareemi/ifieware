import assert from "node:assert/strict";
import crypto from "node:crypto";
import { afterEach, beforeEach, test } from "node:test";
import express from "express";
import whatsappRouter from "../routes/whatsapp.js";
import {
  decideStatusUpdate,
  normalizeInboundMessage,
  normalizeMessageStatus,
  validateWhatsAppSignature,
  verifyWebhookSubscription,
} from "./whatsappWebhook.js";

const APP_SECRET = "test-meta-app-secret";
const VERIFY_TOKEN = "test-verify-token";

const originalSecret = process.env.WHATSAPP_APP_SECRET;
const originalVerifyToken = process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;

beforeEach(() => {
  process.env.WHATSAPP_APP_SECRET = APP_SECRET;
  process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = VERIFY_TOKEN;
});

afterEach(() => {
  if (originalSecret === undefined) delete process.env.WHATSAPP_APP_SECRET;
  else process.env.WHATSAPP_APP_SECRET = originalSecret;
  if (originalVerifyToken === undefined) {
    delete process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN;
  } else {
    process.env.WHATSAPP_WEBHOOK_VERIFY_TOKEN = originalVerifyToken;
  }
});

function sign(rawBody, secret = APP_SECRET) {
  return (
    "sha256=" +
    crypto.createHmac("sha256", secret).update(rawBody).digest("hex")
  );
}

test("validates the X-Hub-Signature-256 HMAC against the raw body", () => {
  const rawBody = Buffer.from('{"object":"whatsapp_business_account"}');
  const signature = sign(rawBody);

  assert.equal(validateWhatsAppSignature(rawBody, signature, APP_SECRET), true);
  assert.equal(
    validateWhatsAppSignature(rawBody, signature, "wrong-secret"),
    false
  );
  assert.equal(
    validateWhatsAppSignature(Buffer.from("{}"), signature, APP_SECRET),
    false
  );
  assert.equal(validateWhatsAppSignature(rawBody, undefined, APP_SECRET), false);
  assert.equal(validateWhatsAppSignature(rawBody, signature, ""), false);
});

test("verifies the GET subscription handshake", () => {
  assert.deepEqual(
    verifyWebhookSubscription(
      { mode: "subscribe", token: VERIFY_TOKEN, challenge: "1158201444" },
      VERIFY_TOKEN
    ),
    { ok: true, challenge: "1158201444" }
  );

  assert.equal(
    verifyWebhookSubscription(
      { mode: "subscribe", token: "wrong", challenge: "1158201444" },
      VERIFY_TOKEN
    ).ok,
    false
  );
  assert.equal(
    verifyWebhookSubscription(
      { mode: "unsubscribe", token: VERIFY_TOKEN, challenge: "1158201444" },
      VERIFY_TOKEN
    ).ok,
    false
  );
  assert.equal(
    verifyWebhookSubscription(
      { mode: "subscribe", token: VERIFY_TOKEN, challenge: "" },
      VERIFY_TOKEN
    ).ok,
    false
  );
  assert.equal(
    verifyWebhookSubscription(
      { mode: "subscribe", token: VERIFY_TOKEN, challenge: "123" },
      ""
    ).status,
    503
  );
});

test("does not let out-of-order or duplicate statuses move backwards", () => {
  assert.equal(decideStatusUpdate(null, "sent").apply, true);
  assert.equal(decideStatusUpdate("sent", "delivered").apply, true);
  assert.equal(decideStatusUpdate("delivered", "read").apply, true);
  assert.equal(decideStatusUpdate("read", "played").apply, true);
  assert.equal(decideStatusUpdate("read", "delivered").apply, false);
  assert.equal(decideStatusUpdate("read", "sent").apply, false);
  assert.equal(decideStatusUpdate("delivered", "delivered").apply, false);
  assert.equal(decideStatusUpdate("sent", "failed").apply, true);
  assert.equal(decideStatusUpdate(null, "failed").apply, true);
  assert.equal(decideStatusUpdate("failed", "sent").apply, false);
  assert.equal(decideStatusUpdate("failed", "delivered").apply, false);
  assert.equal(decideStatusUpdate("delivered", "failed").apply, false);
  assert.equal(decideStatusUpdate("sent", "unknown").apply, false);
});

test("normalizes an inbound text message and contact", () => {
  const message = {
    from: "16505551234",
    from_user_id: "US.13491208655302741918",
    id: "wamid.inbound1",
    timestamp: "1749416383",
    type: "text",
    text: { body: "Does it come in another color?" },
  };
  const value = {
    contacts: [
      {
        profile: { name: "Sheena Nelson" },
        wa_id: "16505551234",
        user_id: "US.13491208655302741918",
      },
    ],
  };

  const record = normalizeInboundMessage(message, value, {
    wabaId: "102290129340398",
    phoneNumberId: "106540352242922",
    displayPhoneNumber: "15550783881",
  });

  assert.equal(record.messageId, "wamid.inbound1");
  assert.equal(record.from, "16505551234");
  assert.equal(record.fromUserId, "US.13491208655302741918");
  assert.equal(record.contactName, "Sheena Nelson");
  assert.equal(record.text, "Does it come in another color?");
  assert.equal(record.timestampUnix, 1749416383);
  assert.equal(record.timestamp.toISOString(), "2025-06-08T20:59:43.000Z");
  assert.equal(record.phoneNumberId, "106540352242922");
});

test("supports BSUID-only inbound messages without a phone number", () => {
  const message = {
    from_user_id: "US.13491208655302741918",
    id: "wamid.bsuid",
    timestamp: "1749416383",
    type: "text",
    text: { body: "Hello" },
  };
  const value = {
    contacts: [
      {
        profile: { name: "Pablo M.", username: "pablomorales" },
        user_id: "US.13491208655302741918",
      },
    ],
  };

  const record = normalizeInboundMessage(message, value, {});
  assert.equal(record.from, null);
  assert.equal(record.fromUserId, "US.13491208655302741918");
  assert.equal(record.contactUsername, "pablomorales");
});

test("normalizes statuses with separate participant keys for groups", () => {
  const groupStatus = {
    id: "wamid.group1",
    status: "delivered",
    timestamp: "1750263773",
    recipient_id: "120363000000000000",
    recipient_type: "group",
    recipient_participant_id: "16505551234",
    recipient_participant_user_id: "US.111",
  };
  const otherParticipant = {
    ...groupStatus,
    recipient_participant_id: "16505559999",
    recipient_participant_user_id: "US.222",
  };

  const first = normalizeMessageStatus(groupStatus, {}, {});
  const second = normalizeMessageStatus(otherParticipant, {}, {});

  assert.equal(first.participantKey, "US.111");
  assert.equal(second.participantKey, "US.222");
  assert.equal(first.status, "delivered");
  assert.equal(first.timestampUnix, 1750263773);
});

test("keeps failed status errors", () => {
  const record = normalizeMessageStatus(
    {
      id: "wamid.fail1",
      status: "failed",
      timestamp: "1751142888",
      recipient_id: "16505551234",
      errors: [{ code: 131049, title: "Not delivered" }],
    },
    {},
    {}
  );
  assert.equal(record.status, "failed");
  assert.equal(record.statusErrors.length, 1);
  assert.equal(record.statusErrors[0].code, 131049);
});

test("webhook route handles verification and rejects bad signatures", async () => {
  const app = express();
  app.use(
    express.json({
      verify: (req, _res, buf) => {
        req.rawBody = buf;
      },
    })
  );
  app.use("/api/whatsapp", whatsappRouter);

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const base = `http://127.0.0.1:${server.address().port}/api/whatsapp/webhook`;

    const verification = await fetch(
      `${base}?hub.mode=subscribe&hub.verify_token=${VERIFY_TOKEN}&hub.challenge=42`
    );
    assert.equal(verification.status, 200);
    assert.equal(await verification.text(), "42");

    const wrongToken = await fetch(
      `${base}?hub.mode=subscribe&hub.verify_token=nope&hub.challenge=42`
    );
    assert.equal(wrongToken.status, 403);

    const payload = JSON.stringify({
      object: "whatsapp_business_account",
      entry: [],
    });
    const invalidSignature = await fetch(base, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-hub-signature-256": sign(payload, "wrong-secret"),
      },
      body: payload,
    });
    assert.equal(invalidSignature.status, 401);
  } finally {
    server.closeAllConnections?.();
    await new Promise((resolve) => server.close(resolve));
  }
});
