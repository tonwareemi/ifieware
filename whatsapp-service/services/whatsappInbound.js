import { getContentType, normalizeMessageContent } from "@whiskeysockets/baileys";
import { prisma } from "../lib/prisma.js";
import { normalizePhoneNumber } from "./whatsappPhone.js";
import { handleInboundWhatsAppMessages } from "./whatsappAssistant.js";

function toUnixSeconds(value) {
  let number;
  if (value && typeof value.toNumber === "function") {
    number = value.toNumber();
  } else {
    number = Number(value);
  }
  if (!Number.isFinite(number) || number <= 0) {
    return Math.floor(Date.now() / 1000);
  }
  return Math.trunc(number);
}

function extractBaileysContent(contentType, content) {
  switch (contentType) {
    case "conversation":
      return {
        type: "text",
        text: String(content.conversation || "").trim(),
      };
    case "extendedTextMessage":
      return {
        type: "text",
        text: String(content.extendedTextMessage?.text || "").trim(),
      };
    case "buttonsResponseMessage": {
      const message = content.buttonsResponseMessage || {};
      return {
        type: "text",
        text: String(
          message.selectedDisplayText || message.selectedButtonId || ""
        ).trim(),
      };
    }
    case "listResponseMessage": {
      const message = content.listResponseMessage || {};
      return {
        type: "text",
        text: String(
          message.title || message.singleSelectReply?.selectedRowId || ""
        ).trim(),
      };
    }
    case "templateButtonReplyMessage": {
      const message = content.templateButtonReplyMessage || {};
      return {
        type: "text",
        text: String(
          message.selectedDisplayText || message.selectedId || ""
        ).trim(),
      };
    }
    case "interactiveResponseMessage": {
      const message = content.interactiveResponseMessage || {};
      let value =
        message.nativeFlowResponseMessage?.paramsJson ||
        message.body?.text ||
        "";
      try {
        const parsed = JSON.parse(value);
        if (parsed && typeof parsed === "object") {
          value = parsed.id || parsed.title || parsed.selectedId || value;
        }
      } catch {
        /* keep the raw value */
      }
      return { type: "text", text: String(value || "").trim() };
    }
    case "imageMessage":
    case "videoMessage":
    case "documentMessage": {
      const type = contentType.replace("Message", "");
      const caption = String(content[contentType]?.caption || "").trim();
      return {
        type,
        text: caption ? `[${type} attached] ${caption}` : "",
      };
    }
    case "audioMessage":
      return { type: "audio", text: "" };
    case "stickerMessage":
      return { type: "sticker", text: "" };
    case "reactionMessage":
      return { type: "reaction", text: "" };
    case "protocolMessage":
      return { type: "system", text: "" };
    case "locationMessage": {
      const location = content.locationMessage || {};
      const details = [location.name, location.address]
        .filter(Boolean)
        .join(" - ");
      return {
        type: "location",
        text: details ? `[Location shared] ${details}` : "[Location shared]",
      };
    }
    case "contactMessage":
    case "contactsArrayMessage":
      return { type: "contacts", text: "[Contact card shared]" };
    default:
      return { type: "unknown", text: "" };
  }
}

// Converts a Baileys WAMessage into the normalized record used by the
// assistant and persistence layer. Returns null for messages that should not
// be answered.
export function normalizeBaileysMessage(rawMessage) {
  const key = rawMessage?.key || {};
  const chatId = key.remoteJid;
  if (!chatId || key.fromMe) return null;

  const isDirectChat =
    chatId.endsWith("@s.whatsapp.net") || chatId.endsWith("@lid");
  if (!isDirectChat) return null;

  const messageId = key.id || rawMessage?.id;
  if (!messageId) return null;

  const content = normalizeMessageContent(rawMessage.message);
  if (!content) return null;

  const contentType = getContentType(content) || "unknown";
  const { type, text } = extractBaileysContent(contentType, content);
  const timestampUnix = toUnixSeconds(rawMessage.messageTimestamp);

  // Some Baileys versions expose the phone-number JID alongside a LID chat.
  // Use it to look up the client record, while replies still go to chatId.
  const phoneJid = chatId.endsWith("@s.whatsapp.net")
    ? chatId
    : key.remoteJidAlt?.endsWith("@s.whatsapp.net")
      ? key.remoteJidAlt
      : null;
  const userPart = phoneJid?.split("@")[0].split(":")[0];
  const from = phoneJid ? normalizePhoneNumber(userPart) : null;

  return {
    messageId: String(messageId),
    chatId,
    from: from || null,
    senderName: rawMessage.pushName || null,
    type,
    text,
    message: content,
    timestampUnix,
    timestamp: new Date(timestampUnix * 1000),
  };
}

async function saveInboundMessage(record) {
  try {
    await prisma.whatsAppInboundMessage.create({
      data: {
        messageId: record.messageId,
        chatId: record.chatId,
        from: record.from,
        senderName: record.senderName,
        type: record.type,
        text: record.text,
        message: record.message,
        timestampUnix: record.timestampUnix,
        timestamp: record.timestamp,
        receivedAt: new Date(),
      },
    });
    return true;
  } catch (error) {
    if (error.code === "P2002") return false;
    throw error;
  }
}

export async function handleIncomingBaileysMessages(messages = []) {
  const records = [];
  for (const rawMessage of messages) {
    const record = normalizeBaileysMessage(rawMessage);
    if (!record) continue;
    try {
      if (await saveInboundMessage(record)) records.push(record);
    } catch (error) {
      console.error("Could not store WhatsApp inbound message:", error.message);
    }
  }
  if (records.length) {
    await handleInboundWhatsAppMessages(records);
  }
  return records.length;
}
