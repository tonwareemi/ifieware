import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../app.js";

test("whatsapp service routes require the configured service token", async () => {
  const originalToken = process.env.WHATSAPP_SERVICE_TOKEN;
  const originalVercel = process.env.VERCEL;
  const originalRender = process.env.RENDER;
  const originalStorage = process.env.WHATSAPP_AUTH_STORAGE;
  process.env.WHATSAPP_SERVICE_TOKEN = "test-service-token";
  delete process.env.VERCEL;
  delete process.env.RENDER;
  delete process.env.WHATSAPP_AUTH_STORAGE;

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const base = `http://127.0.0.1:${server.address().port}`;

    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);

    const unauthorized = await fetch(`${base}/status?token=wrong`);
    assert.equal(unauthorized.status, 401);

    const status = await fetch(`${base}/status`, {
      headers: { Authorization: "Bearer test-service-token" },
    });
    assert.equal(status.status, 200);
    const body = await status.json();
    assert.equal(body.status, "ok");
    assert.equal(body.connected, false);
    assert.equal(body.authStorage, "file");

    const invalidSend = await fetch(`${base}/send`, {
      method: "POST",
      headers: {
        Authorization: "Bearer test-service-token",
        "Content-Type": "application/json",
      },
      body: JSON.stringify({}),
    });
    assert.equal(invalidSend.status, 400);
    const invalidBody = await invalidSend.json();
    assert.equal(invalidBody.sent, false);

    const unauthorizedReminders = await fetch(`${base}/reminders/run`, {
      method: "POST",
    });
    assert.equal(unauthorizedReminders.status, 401);

    const disconnectedReminders = await fetch(`${base}/reminders/run`, {
      method: "POST",
      headers: { Authorization: "Bearer test-service-token" },
    });
    assert.equal(disconnectedReminders.status, 503);
  } finally {
    await new Promise((resolve) => server.close(resolve));
    if (originalToken === undefined) delete process.env.WHATSAPP_SERVICE_TOKEN;
    else process.env.WHATSAPP_SERVICE_TOKEN = originalToken;
    if (originalVercel === undefined) delete process.env.VERCEL;
    else process.env.VERCEL = originalVercel;
    if (originalRender === undefined) delete process.env.RENDER;
    else process.env.RENDER = originalRender;
    if (originalStorage === undefined) delete process.env.WHATSAPP_AUTH_STORAGE;
    else process.env.WHATSAPP_AUTH_STORAGE = originalStorage;
  }
});
