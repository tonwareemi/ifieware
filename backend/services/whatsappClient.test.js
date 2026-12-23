import assert from "node:assert/strict";
import http from "node:http";
import { test } from "node:test";
import {
  sendWhatsAppJidMessage,
  sendWhatsAppMessage,
} from "./whatsappClient.js";

function startMockService(handler) {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      let raw = "";
      req.on("data", (chunk) => {
        raw += chunk;
      });
      req.on("end", () => {
        let body = null;
        try {
          body = raw ? JSON.parse(raw) : null;
        } catch {
          body = raw;
        }
        handler({ req, body }, res);
      });
    });
    server.listen(0, "127.0.0.1", () => {
      resolve({
        server,
        baseUrl: `http://127.0.0.1:${server.address().port}`,
      });
    });
  });
}

function closeServer(server) {
  return new Promise((resolve) => server.close(resolve));
}

test("posts phone messages to the standalone WhatsApp service", async () => {
  const originalUrl = process.env.WHATSAPP_SERVICE_URL;
  const originalToken = process.env.WHATSAPP_SERVICE_TOKEN;
  let received = null;

  const { server, baseUrl } = await startMockService(({ req, body }, res) => {
    received = { req, body };
    res.writeHead(200, { "Content-Type": "application/json" });
    res.end(JSON.stringify({ sent: true, messageId: "MSG1" }));
  });
  process.env.WHATSAPP_SERVICE_URL = `${baseUrl}/`;
  process.env.WHATSAPP_SERVICE_TOKEN = "shared-secret";

  try {
    const result = await sendWhatsAppMessage("+234 801 234 5678", "Hello", 5000);
    assert.deepEqual(result, { sent: true, messageId: "MSG1" });
    assert.equal(received.req.method, "POST");
    assert.equal(received.req.url, "/send");
    assert.equal(received.req.headers.authorization, "Bearer shared-secret");
    assert.deepEqual(received.body, {
      to: "2348012345678",
      message: "Hello",
      timeoutMs: 5000,
    });

    const invalid = await sendWhatsAppMessage("123", "Hello");
    assert.equal(invalid.sent, false);
    assert.equal(invalid.error, "Invalid phone number");
  } finally {
    await closeServer(server);
    if (originalUrl === undefined) delete process.env.WHATSAPP_SERVICE_URL;
    else process.env.WHATSAPP_SERVICE_URL = originalUrl;
    if (originalToken === undefined) delete process.env.WHATSAPP_SERVICE_TOKEN;
    else process.env.WHATSAPP_SERVICE_TOKEN = originalToken;
  }
});

test("forwards chat IDs and surfaces service errors", async () => {
  const originalUrl = process.env.WHATSAPP_SERVICE_URL;
  const originalToken = process.env.WHATSAPP_SERVICE_TOKEN;
  let receivedBody = null;
  let mode = "error";

  const { server, baseUrl } = await startMockService(({ body }, res) => {
    receivedBody = body;
    res.writeHead(mode === "error" ? 401 : 200, {
      "Content-Type": "application/json",
    });
    res.end(
      JSON.stringify(
        mode === "error" ? { error: "Unauthorized" } : { sent: true }
      )
    );
  });
  process.env.WHATSAPP_SERVICE_URL = baseUrl;
  process.env.WHATSAPP_SERVICE_TOKEN = "shared-secret";

  try {
    const failed = await sendWhatsAppJidMessage("123456@lid", "Hi");
    assert.deepEqual(failed, { sent: false, error: "Unauthorized" });
    assert.equal(receivedBody.chatId, "123456@lid");
    assert.equal(receivedBody.message, "Hi");

    mode = "ok";
    const sent = await sendWhatsAppJidMessage("123456@lid", "Hi", 2500);
    assert.deepEqual(sent, { sent: true });

    delete process.env.WHATSAPP_SERVICE_URL;
    const unconfigured = await sendWhatsAppMessage("2348012345678", "Hi");
    assert.equal(unconfigured.sent, false);
    assert.match(unconfigured.error, /not configured/);
  } finally {
    await closeServer(server);
    if (originalUrl === undefined) delete process.env.WHATSAPP_SERVICE_URL;
    else process.env.WHATSAPP_SERVICE_URL = originalUrl;
    if (originalToken === undefined) delete process.env.WHATSAPP_SERVICE_TOKEN;
    else process.env.WHATSAPP_SERVICE_TOKEN = originalToken;
  }
});
