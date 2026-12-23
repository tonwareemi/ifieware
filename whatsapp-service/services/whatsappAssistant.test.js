import assert from "node:assert/strict";
import { test } from "node:test";
import {
  buildCareSystemPrompt,
  buildChatMessages,
  buildGeminiContents,
  extractInboundText,
  formatOwnerAlert,
  generateOpenRouterReply,
  getCareNotifyNumber,
  parseAssistantOutput,
  serializeAppointmentForAssistant,
} from "./whatsappAssistant.js";

test("extracts text from normalized Baileys messages", () => {
  assert.equal(
    extractInboundText({
      type: "text",
      text: " How do I cancel? ",
    }),
    "How do I cancel?"
  );
  assert.equal(
    extractInboundText({
      type: "image",
      text: "[image attached] My payment receipt",
    }),
    "[image attached] My payment receipt"
  );
  assert.equal(
    extractInboundText({
      type: "image",
      text: "",
    }),
    ""
  );
  assert.equal(
    extractInboundText({
      type: "audio",
      text: "",
    }),
    ""
  );
  assert.equal(
    extractInboundText({
      type: "reaction",
      text: "👍",
    }),
    null
  );
  assert.equal(
    extractInboundText({
      type: "sticker",
      text: "",
    }),
    null
  );
  assert.equal(
    extractInboundText({
      type: "location",
      text: "[Location shared] Shop - 12 Main St",
    }),
    "[Location shared] Shop - 12 Main St"
  );
});

test("parses AI JSON, fenced JSON, and plain-text replies", () => {
  const parsed = parseAssistantOutput(
    JSON.stringify({
      reply: "You can cancel from your account.",
      requires_action: false,
      action_summary: "",
      priority: "normal",
    })
  );
  assert.deepEqual(parsed, {
    reply: "You can cancel from your account.",
    requiresAction: false,
    actionSummary: "",
    priority: "normal",
  });

  const fenced = parseAssistantOutput(
    '```json\n{"reply":"Escalated.","requires_action":true,"action_summary":"Refund stuck","priority":"HIGH"}\n```'
  );
  assert.equal(fenced.requiresAction, true);
  assert.equal(fenced.actionSummary, "Refund stuck");
  assert.equal(fenced.priority, "high");

  const plain = parseAssistantOutput("Just a plain reply");
  assert.equal(plain.reply, "Just a plain reply");
  assert.equal(plain.requiresAction, false);
});

test("treats string action flags and team-notified replies as requiring action", () => {
  const stringFlag = parseAssistantOutput(
    JSON.stringify({
      reply: "I have escalated this.",
      requires_action: "true",
      action_summary: "Payment issue",
      priority: "normal",
    })
  );
  assert.equal(stringFlag.requiresAction, true);
  assert.equal(stringFlag.actionSummary, "Payment issue");

  const mismatch = parseAssistantOutput(
    JSON.stringify({
      reply: "I've notified our team and someone will follow up shortly.",
      requires_action: false,
      action_summary: "",
      priority: "normal",
    })
  );
  assert.equal(mismatch.requiresAction, true);
  assert.match(mismatch.actionSummary, /notified/i);

  const plain = parseAssistantOutput(
    "Thanks. I've passed your message to our support team and they will follow up."
  );
  assert.equal(plain.requiresAction, true);
  assert.match(plain.actionSummary, /notified/i);
});

test("rejects empty or reply-less AI responses", () => {
  assert.throws(() => parseAssistantOutput(""), /empty/i);
  assert.throws(
    () => parseAssistantOutput('{"requires_action":false}'),
    /missing a reply/i
  );
});

test("builds chat completions messages from conversation history", () => {
  const messages = buildChatMessages(
    [
      { kind: "inbound", text: "Hi" },
      { kind: "reply", text: "Hello! How can I help?" },
      { kind: "reply", text: "Follow-up question?" },
      { kind: "owner_alert", text: "ignored" },
    ],
    "Where are my bookings?"
  );
  assert.deepEqual(messages, [
    { role: "user", content: "Hi" },
    {
      role: "assistant",
      content: "Hello! How can I help?\n\nFollow-up question?",
    },
    { role: "user", content: "Where are my bookings?" },
  ]);
});

test("system prompt includes app knowledge and client context", () => {
  const prompt = buildCareSystemPrompt({
    client: { name: "Ada" },
    appointments: [],
  });
  assert.match(prompt, /ifieware Care/);
  assert.match(prompt, /requires_action/);
  assert.match(prompt, /6-digit verification code/);
  assert.match(prompt, /"name":"Ada"/);
});

test("formats owner escalation alerts with client and action details", () => {
  const alert = formatOwnerAlert({
    record: {
      from: "16505551234",
      chatId: "16505551234@s.whatsapp.net",
      senderName: "Sheena Nelson",
      type: "text",
    },
    text: "Please cancel my appointment.",
    result: {
      reply: "I've notified the team.",
      requiresAction: true,
      actionSummary: "Client wants appointment cancelled.",
      priority: "high",
    },
    sendResult: { sent: true },
    context: { client: { name: "Sheena Nelson" }, appointments: [] },
  });
  assert.match(alert, /ACTION REQUIRED/);
  assert.match(alert, /Priority: high/);
  assert.match(alert, /Sheena Nelson/);
  assert.match(alert, /\+16505551234/);
  assert.doesNotMatch(alert, /chat:/);
  assert.match(alert, /Client wants appointment cancelled\./);
  assert.match(alert, /Auto-reply sent to client/);
});

test("owner alert identifies LID-only contacts by chat id", () => {
  const alert = formatOwnerAlert({
    record: {
      from: null,
      chatId: "1234567890@lid",
      senderName: "LID User",
      type: "text",
    },
    text: "Hello support",
    result: {
      reply: "How can I help?",
      requiresAction: true,
      actionSummary: "Follow up with this client.",
      priority: "normal",
    },
    sendResult: { sent: false, error: "WhatsApp not connected" },
    context: { client: null, appointments: [] },
  });
  assert.match(alert, /phone number hidden \(chat: 1234567890@lid\)/);
  assert.match(alert, /Auto-reply NOT sent: WhatsApp not connected/);
});

test("calls the OpenRouter API with system context and parses the reply", async () => {
  const originalFetch = globalThis.fetch;
  const originalKey = process.env.OPENROUTER_API_KEY;
  const originalModel = process.env.OPENROUTER_MODEL;
  const calls = [];
  process.env.OPENROUTER_API_KEY = "test-openrouter-key";
  process.env.OPENROUTER_MODEL = "openrouter-test-model";

  globalThis.fetch = async (url, options) => {
    calls.push({ url: String(url), options });
    return {
      ok: true,
      status: 200,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify({
                reply: "Refunds are automatic after 1 hour.",
                requires_action: false,
                action_summary: "",
                priority: "normal",
              }),
            },
          },
        ],
      }),
    };
  };

  try {
    const result = await generateOpenRouterReply({
      text: "How do refunds work?",
      history: [{ kind: "inbound", text: "Hi" }],
      context: { client: null, appointments: [] },
    });

    assert.equal(result.reply, "Refunds are automatic after 1 hour.");
    assert.equal(result.requiresAction, false);
    assert.equal(calls.length, 1);
    assert.match(
      calls[0].url,
      /openrouter\.ai\/api\/v1\/chat\/completions$/
    );
    assert.equal(calls[0].options.headers["Authorization"], "Bearer test-openrouter-key");
    const body = JSON.parse(calls[0].options.body);
    const systemPrompt = body.messages[0].content;
    assert.match(systemPrompt, /ifieware Care/);
    assert.match(systemPrompt, /APP KNOWLEDGE/);
    assert.match(systemPrompt, /Cancellations and refunds/);
    assert.match(systemPrompt, /retry refund/);
    assert.equal(body.model, "openrouter-test-model");
  } finally {
    globalThis.fetch = originalFetch;
    if (originalKey === undefined) delete process.env.OPENROUTER_API_KEY;
    else process.env.OPENROUTER_API_KEY = originalKey;
    if (originalModel === undefined) delete process.env.OPENROUTER_MODEL;
    else process.env.OPENROUTER_MODEL = originalModel;
  }
});

test("serializes client appointments without sensitive payment fields", () => {
  const appointment = serializeAppointmentForAssistant(
    {
      title: "Haircut",
      date: "2099-01-01",
      time: "10:00",
      duration: 60,
      status: "scheduled",
      payment: {
        status: "paid",
        currency: "NGN",
        amount: 5000,
        refundStatus: "none",
        codeHash: "secret-hash",
        codeEncrypted: "secret-encrypted",
        codeIssuedAt: new Date("2026-12-20T10:00:00Z"),
        codeExpiresAt: new Date("2099-01-01T11:00:00Z"),
      },
    },
    "Ada Beauty",
    new Date("2026-12-23T10:00:00Z")
  );
  assert.equal(appointment.vendor, "Ada Beauty");
  assert.equal(appointment.codeStatus, "active");
  assert.equal(appointment.canClientCancel, true);
  assert.equal("codeHash" in appointment, false);
  assert.equal("codeEncrypted" in appointment, false);
});

test("resolves the team escalation WhatsApp number only from the env", () => {
  const original = process.env.WHATSAPP_CARE_NOTIFY_NUMBER;
  try {
    process.env.WHATSAPP_CARE_NOTIFY_NUMBER = "+234 801 234 5678";
    assert.equal(getCareNotifyNumber(), "2348012345678");

    process.env.WHATSAPP_CARE_NOTIFY_NUMBER = "08012345678";
    assert.equal(getCareNotifyNumber(), "2348012345678");

    delete process.env.WHATSAPP_CARE_NOTIFY_NUMBER;
    assert.equal(getCareNotifyNumber(), "");

    process.env.WHATSAPP_CARE_NOTIFY_NUMBER = "not-a-number";
    assert.equal(getCareNotifyNumber(), "");
  } finally {
    if (original === undefined) delete process.env.WHATSAPP_CARE_NOTIFY_NUMBER;
    else process.env.WHATSAPP_CARE_NOTIFY_NUMBER = original;
  }
});
