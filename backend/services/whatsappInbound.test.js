import assert from "node:assert/strict";
import { test } from "node:test";
import { normalizeBaileysMessage } from "./whatsappInbound.js";

const messageTimestamp = { toNumber: () => 1766400000 };

test("normalizes a direct Baileys text message", () => {
  const record = normalizeBaileysMessage({
    key: {
      id: "ABC123",
      remoteJid: "2348012345678@s.whatsapp.net",
      fromMe: false,
    },
    pushName: "Ada",
    message: { conversation: " How do I book? " },
    messageTimestamp,
  });

  assert.equal(record.messageId, "ABC123");
  assert.equal(record.chatId, "2348012345678@s.whatsapp.net");
  assert.equal(record.from, "2348012345678");
  assert.equal(record.senderName, "Ada");
  assert.equal(record.type, "text");
  assert.equal(record.text, "How do I book?");
  assert.equal(record.timestampUnix, 1766400000);
});

test("extracts extended text, media captions, and button replies", () => {
  const extended = normalizeBaileysMessage({
    key: { id: "1", remoteJid: "2348012345678@s.whatsapp.net" },
    message: { extendedTextMessage: { text: "Where is my code?" } },
    messageTimestamp,
  });
  assert.equal(extended.text, "Where is my code?");

  const image = normalizeBaileysMessage({
    key: { id: "2", remoteJid: "2348012345678@s.whatsapp.net" },
    message: { imageMessage: { caption: "Payment receipt" } },
    messageTimestamp,
  });
  assert.equal(image.type, "image");
  assert.equal(image.text, "[image attached] Payment receipt");

  const audio = normalizeBaileysMessage({
    key: { id: "3", remoteJid: "2348012345678@s.whatsapp.net" },
    message: { audioMessage: { seconds: 5 } },
    messageTimestamp,
  });
  assert.equal(audio.type, "audio");
  assert.equal(audio.text, "");

  const button = normalizeBaileysMessage({
    key: { id: "4", remoteJid: "2348012345678@s.whatsapp.net" },
    message: {
      buttonsResponseMessage: { selectedDisplayText: "My bookings" },
    },
    messageTimestamp,
  });
  assert.equal(button.type, "text");
  assert.equal(button.text, "My bookings");
});

test("only accepts incoming direct chats", () => {
  const baseKey = { id: "1", remoteJid: "2348012345678@s.whatsapp.net" };
  const message = { conversation: "Hi" };

  assert.equal(
    normalizeBaileysMessage({
      key: { ...baseKey, fromMe: true },
      message,
      messageTimestamp,
    }),
    null
  );
  assert.equal(
    normalizeBaileysMessage({
      key: { id: "2", remoteJid: "123456789@g.us" },
      message,
      messageTimestamp,
    }),
    null
  );
  assert.equal(
    normalizeBaileysMessage({
      key: { id: "3", remoteJid: "status@broadcast" },
      message,
      messageTimestamp,
    }),
    null
  );
});

test("keeps LID chat ids and resolves phone from remoteJidAlt when available", () => {
  const record = normalizeBaileysMessage({
    key: {
      id: "LID1",
      remoteJid: "99887766@lid",
      remoteJidAlt: "2348012345678@s.whatsapp.net",
      fromMe: false,
    },
    message: { conversation: "Hello" },
    messageTimestamp,
  });

  assert.equal(record.chatId, "99887766@lid");
  assert.equal(record.from, "2348012345678");
  assert.equal(record.senderName, null);
  assert.equal(record.timestamp instanceof Date, true);
});

test("handles LID-only chats without a phone number and view-once wrappers", () => {
  const record = normalizeBaileysMessage({
    key: {
      id: "LID2",
      remoteJid: "99887766@lid",
      fromMe: false,
    },
    message: {
      ephemeralMessage: {
        message: { extendedTextMessage: { text: "Hidden phone" } },
      },
    },
    messageTimestamp,
  });

  assert.equal(record.from, null);
  assert.equal(record.chatId, "99887766@lid");
  assert.equal(record.text, "Hidden phone");
});
