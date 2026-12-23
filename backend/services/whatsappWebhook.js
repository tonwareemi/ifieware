import crypto from "node:crypto";
import WhatsAppWebhookEvent from "../models/WhatsAppWebhookEvent.js";
import WhatsAppInboundMessage from "../models/WhatsAppInboundMessage.js";
import WhatsAppMessageStatus from "../models/WhatsAppMessageStatus.js";

// Statuses progress in this order. "failed" is handled separately because it
// is not part of the progression and must not be overwritten by a late "sent".
export const STATUS_RANKS = Object.freeze({
  sent: 1,
  delivered: 2,
  read: 3,
  played: 4,
});

export const FAILED_STATUS = "failed";

export function safeCompare(a, b) {
  const left = Buffer.from(String(a ?? ""));
  const right = Buffer.from(String(b ?? ""));
  if (left.length !== right.length) return false;
  return crypto.timingSafeEqual(left, right);
}

// Validates Meta's X-Hub-Signature-256 header: an HMAC-SHA256 of the raw POST
// body using the Meta app secret as the key.
export function validateWhatsAppSignature(
  rawBody,
  signatureHeader,
  appSecret
) {
  if (!rawBody || !signatureHeader || !appSecret) return false;
  const body = Buffer.isBuffer(rawBody)
    ? rawBody
    : Buffer.from(String(rawBody));
  const expected =
    "sha256=" +
    crypto.createHmac("sha256", String(appSecret)).update(body).digest("hex");
  return safeCompare(expected, String(signatureHeader).trim());
}

// Validates the GET verification handshake used when the callback URL or
// verify token is saved in the App Dashboard.
export function verifyWebhookSubscription(
  { mode, token, challenge },
  expectedToken
) {
  if (!expectedToken) {
    return {
      ok: false,
      status: 503,
      error: "WhatsApp webhook verify token is not configured",
    };
  }
  if (
    mode !== "subscribe" ||
    typeof token !== "string" ||
    !safeCompare(token, expectedToken)
  ) {
    return { ok: false, status: 403, error: "Webhook verification failed" };
  }
  if (typeof challenge !== "string" || !challenge) {
    return { ok: false, status: 400, error: "Missing hub.challenge" };
  }
  return { ok: true, challenge };
}

// Decides whether an incoming status should replace the stored one.
export function decideStatusUpdate(currentStatus, nextStatus) {
  const isKnown =
    nextStatus === FAILED_STATUS || Object.hasOwn(STATUS_RANKS, nextStatus);
  if (!isKnown) return { apply: false, reason: "unknown_status" };
  if (!currentStatus) return { apply: true, reason: "new" };
  if (currentStatus === nextStatus) return { apply: false, reason: "duplicate" };
  if (currentStatus === FAILED_STATUS) {
    return { apply: false, reason: "failed_is_terminal" };
  }
  if (nextStatus === FAILED_STATUS) {
    // A failure may replace a pending/sent state, but must never roll back a
    // message that was already delivered, read, or played.
    const currentRank = STATUS_RANKS[currentStatus] || 0;
    return currentRank <= STATUS_RANKS.sent
      ? { apply: true, reason: "failed" }
      : { apply: false, reason: "later_status_kept" };
  }
  const currentRank = STATUS_RANKS[currentStatus] || 0;
  const nextRank = STATUS_RANKS[nextStatus];
  if (nextRank > currentRank) return { apply: true, reason: "advanced" };
  return { apply: false, reason: "out_of_order" };
}

function toUnixNumber(value) {
  if (value === null || value === undefined || value === "") return null;
  const num = Number(value);
  return Number.isFinite(num) && num > 0 ? Math.trunc(num) : null;
}

function toDate(unixSeconds) {
  return unixSeconds == null ? null : new Date(unixSeconds * 1000);
}

function findContact(contacts, phone, userId) {
  if (!Array.isArray(contacts) || !contacts.length) return null;
  return (
    contacts.find(
      (contact) =>
        (userId && contact?.user_id && contact.user_id === userId) ||
        (phone && contact?.wa_id && String(contact.wa_id) === String(phone))
    ) ||
    (contacts.length === 1 ? contacts[0] : null)
  );
}

function buildContext(entry, change) {
  const value = change?.value || {};
  const metadata = value.metadata || {};
  return {
    wabaId: entry?.id != null ? String(entry.id) : null,
    field: change?.field != null ? String(change.field) : null,
    phoneNumberId:
      metadata.phone_number_id != null ? String(metadata.phone_number_id) : null,
    displayPhoneNumber:
      metadata.display_phone_number != null
        ? String(metadata.display_phone_number)
        : null,
  };
}

export function normalizeInboundMessage(message, value, context) {
  if (!message || !message.id) return null;
  const timestampUnix = toUnixNumber(message.timestamp);
  const from = message.from != null ? String(message.from) : null;
  const fromUserId = message.from_user_id || null;
  const contact = findContact(
    value?.contacts,
    from,
    fromUserId || message.from_user_id
  );
  return {
    messageId: String(message.id),
    wabaId: context?.wabaId ?? null,
    phoneNumberId: context?.phoneNumberId ?? null,
    displayPhoneNumber: context?.displayPhoneNumber ?? null,
    from,
    fromUserId: fromUserId || contact?.user_id || null,
    fromParentUserId:
      message.from_parent_user_id || contact?.parent_user_id || null,
    contactName: contact?.profile?.name || null,
    contactUsername: contact?.profile?.username || null,
    type: message.type || null,
    text: message.text?.body ?? null,
    message,
    timestampUnix,
    timestamp: toDate(timestampUnix),
  };
}

export function normalizeMessageStatus(status, value, context) {
  if (!status || !status.id || !status.status) return null;
  const timestampUnix = toUnixNumber(status.timestamp);
  const recipientId =
    status.recipient_id != null ? String(status.recipient_id) : null;
  const recipientUserId = status.recipient_user_id || null;
  const contact = findContact(
    value?.contacts,
    recipientId,
    recipientUserId
  );
  const recipientParticipantUserId =
    status.recipient_participant_user_id || null;
  const recipientParticipantId =
    status.recipient_participant_id != null
      ? String(status.recipient_participant_id)
      : null;

  return {
    messageId: String(status.id),
    participantKey: recipientParticipantUserId || recipientParticipantId || "",
    wabaId: context?.wabaId ?? null,
    phoneNumberId: context?.phoneNumberId ?? null,
    displayPhoneNumber: context?.displayPhoneNumber ?? null,
    status: String(status.status),
    statusRank:
      status.status === FAILED_STATUS
        ? null
        : STATUS_RANKS[status.status] ?? null,
    recipientId: recipientId || (contact?.wa_id ? String(contact.wa_id) : null),
    recipientUserId: recipientUserId || contact?.user_id || null,
    recipientParentUserId:
      status.recipient_parent_user_id || contact?.parent_user_id || null,
    recipientType: status.recipient_type || null,
    recipientParticipantId,
    recipientParticipantUserId,
    contactName: contact?.profile?.name || null,
    contactUsername: contact?.profile?.username || null,
    conversation: status.conversation || null,
    pricing: status.pricing || null,
    statusErrors: Array.isArray(status.errors) ? status.errors : [],
    bizOpaqueCallbackData: status.biz_opaque_callback_data || null,
    timestampUnix,
    timestamp: toDate(timestampUnix),
  };
}

function buildStatusFields(record) {
  const fields = {
    status: record.status,
    statusRank: record.statusRank,
    statusTimestamp: record.timestamp,
    timestampUnix: record.timestampUnix,
  };
  const optionalFields = [
    "wabaId",
    "phoneNumberId",
    "displayPhoneNumber",
    "recipientId",
    "recipientUserId",
    "recipientParentUserId",
    "recipientType",
    "recipientParticipantId",
    "recipientParticipantUserId",
    "contactName",
    "contactUsername",
    "conversation",
    "pricing",
    "bizOpaqueCallbackData",
  ];
  for (const key of optionalFields) {
    const value = record[key];
    if (value !== null && value !== undefined && value !== "") {
      fields[key] = value;
    }
  }
  if (record.status === FAILED_STATUS) {
    fields.statusErrors = record.statusErrors || [];
  }
  return fields;
}

function historyEntry(record) {
  return {
    status: record.status,
    timestamp: record.timestamp,
    timestampUnix: record.timestampUnix,
    ...(record.statusErrors?.length ? { statusErrors: record.statusErrors } : {}),
  };
}

async function saveInboundMessage(record) {
  try {
    const result = await WhatsAppInboundMessage.updateOne(
      { messageId: record.messageId },
      { $setOnInsert: { ...record, receivedAt: new Date() } },
      { upsert: true }
    );
    return result.upsertedCount > 0;
  } catch (error) {
    if (error?.code === 11000) return false;
    throw error;
  }
}

async function applyStatus(record) {
  const known =
    record.status === FAILED_STATUS ||
    Object.hasOwn(STATUS_RANKS, record.status);
  if (!known) return "skipped";

  const identity = {
    messageId: record.messageId,
    participantKey: record.participantKey,
  };

  for (let attempt = 0; attempt < 3; attempt += 1) {
    const existing = await WhatsAppMessageStatus.findOne(identity).lean();

    if (!existing) {
      try {
        await WhatsAppMessageStatus.create({
          ...identity,
          ...buildStatusFields(record),
          history: [historyEntry(record)],
        });
        return "created";
      } catch (error) {
        if (error?.code === 11000) continue;
        throw error;
      }
    }

    const decision = decideStatusUpdate(existing.status, record.status);
    if (!decision.apply) return "skipped";

    // Guard the update with the status we read so concurrent webhooks cannot
    // move the progression backwards.
    const result = await WhatsAppMessageStatus.updateOne(
      { ...identity, status: existing.status },
      {
        $set: buildStatusFields(record),
        $push: { history: historyEntry(record) },
      }
    );
    if (result.matchedCount > 0) return "updated";
  }

  return "skipped";
}

async function processWebhookChange(entry, change) {
  const context = buildContext(entry, change);
  if (context.field !== "messages") {
    return { field: context.field, ignored: true, inboundMessages: 0, statuses: 0 };
  }

  const value = change?.value || {};
  let inboundMessages = 0;
  let statuses = 0;

  const messages = Array.isArray(value.messages) ? value.messages : [];
  for (const message of messages) {
    const record = normalizeInboundMessage(message, value, context);
    if (!record) continue;
    if (await saveInboundMessage(record)) inboundMessages += 1;
  }

  const statusList = Array.isArray(value.statuses) ? value.statuses : [];
  for (const status of statusList) {
    const record = normalizeMessageStatus(status, value, context);
    if (!record) continue;
    const outcome = await applyStatus(record);
    if (outcome !== "skipped") statuses += 1;
  }

  return { field: context.field, ignored: false, inboundMessages, statuses };
}

function hashChange(entry, change) {
  return crypto
    .createHash("sha256")
    .update(
      JSON.stringify({
        id: entry?.id ?? null,
        field: change?.field ?? null,
        value: change?.value ?? null,
      })
    )
    .digest("hex");
}

// Captures and processes a verified WhatsApp webhook payload. Throws when a
// change fails so the route can return 500 and Meta will retry; all handlers
// are idempotent.
export async function processWhatsAppWebhook(payload) {
  const summary = {
    entries: 0,
    changes: 0,
    duplicates: 0,
    ignored: 0,
    inboundMessages: 0,
    statusUpdates: 0,
  };
  if (!payload || typeof payload !== "object") return summary;
  if (
    payload.object &&
    payload.object !== "whatsapp_business_account"
  ) {
    summary.ignored += 1;
    return summary;
  }

  const entries = Array.isArray(payload.entry) ? payload.entry : [];
  for (const entry of entries) {
    summary.entries += 1;
    const changes = Array.isArray(entry?.changes) ? entry.changes : [];
    for (const change of changes) {
      summary.changes += 1;

      const context = buildContext(entry, change);
      const eventKey = hashChange(entry, change);
      let log = await WhatsAppWebhookEvent.findOne({ eventKey });

      if (log?.processingStatus === "processed") {
        summary.duplicates += 1;
        continue;
      }

      if (!log) {
        try {
          log = await WhatsAppWebhookEvent.create({
            eventKey,
            object: typeof payload.object === "string"
              ? payload.object
              : "whatsapp_business_account",
            wabaId: context.wabaId,
            field: context.field,
            phoneNumberId: context.phoneNumberId,
            payload: change,
          });
        } catch (error) {
          if (error?.code === 11000) {
            summary.duplicates += 1;
            continue;
          }
          throw error;
        }
      }

      try {
        const result = await processWebhookChange(entry, change);
        summary.inboundMessages += result.inboundMessages;
        summary.statusUpdates += result.statuses;
        if (result.ignored) summary.ignored += 1;
        await WhatsAppWebhookEvent.updateOne(
          { _id: log._id },
          {
            $set: {
              processingStatus: "processed",
              processedAt: new Date(),
              error: null,
            },
          }
        );
      } catch (error) {
        await WhatsAppWebhookEvent.updateOne(
          { _id: log._id },
          {
            $set: {
              processingStatus: "failed",
              error: String(error?.message || error),
            },
          }
        ).catch(() => {});
        throw error;
      }
    }
  }

  return summary;
}
