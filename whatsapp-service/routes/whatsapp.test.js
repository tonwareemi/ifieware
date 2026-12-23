import assert from "node:assert/strict";
import { test } from "node:test";
import app from "../app.js";
import { encodeQrMatrix, renderQrLinkPage } from "./whatsapp.js";

test("whatsapp service routes require the configured service token", async () => {
  const originalToken = process.env.WHATSAPP_SERVICE_TOKEN;
  const originalVercel = process.env.VERCEL;
  const originalRender = process.env.RENDER;
  const originalStorage = process.env.WHATSAPP_AUTH_STORAGE;
  const originalNotify = process.env.WHATSAPP_CARE_NOTIFY_NUMBER;
  process.env.WHATSAPP_SERVICE_TOKEN = "test-service-token";
  delete process.env.VERCEL;
  delete process.env.RENDER;
  delete process.env.WHATSAPP_AUTH_STORAGE;
  delete process.env.WHATSAPP_CARE_NOTIFY_NUMBER;

  const server = await new Promise((resolve) => {
    const instance = app.listen(0, () => resolve(instance));
  });

  try {
    const base = `http://127.0.0.1:${server.address().port}`;

    const health = await fetch(`${base}/health`);
    assert.equal(health.status, 200);
    const healthBody = await health.json();
    assert.equal(healthBody.status, "ok");
    assert.equal(healthBody.service, "whatsapp-service");
    assert.equal(typeof healthBody.database.connected, "boolean");
    assert.equal(healthBody.whatsapp.connected, false);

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
    assert.equal(body.careNotifyConfigured, false);
    assert.equal(body.careNotifyNumber, null);
    assert.equal(body.careNotifyIsSelf, false);
    assert.equal(body.linkedNumber, null);
    assert.equal(body.lastTeamAlert, null);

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

    const unconfiguredTeamTest = await fetch(
      `${base}/care/test-notification`,
      {
        method: "POST",
        headers: { Authorization: "Bearer test-service-token" },
      }
    );
    assert.equal(unconfiguredTeamTest.status, 503);

    const unauthorizedQr = await fetch(`${base}/link/qr?token=wrong`);
    assert.equal(unauthorizedQr.status, 401);

    const qrState = await fetch(`${base}/link/qr`, {
      headers: { Authorization: "Bearer test-service-token" },
    });
    assert.equal(qrState.status, 200);
    const qrBody = await qrState.json();
    assert.equal(qrBody.connected, false);
    assert.equal(qrBody.qr, null);

    const unauthorizedLink = await fetch(`${base}/link?token=wrong`, {
      headers: { Accept: "text/html" },
    });
    assert.equal(unauthorizedLink.status, 401);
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
    if (originalNotify === undefined) delete process.env.WHATSAPP_CARE_NOTIFY_NUMBER;
    else process.env.WHATSAPP_CARE_NOTIFY_NUMBER = originalNotify;
  }
});

test("renders the QR link page with a canvas and encodes QR modules", () => {
  const html = renderQrLinkPage("test-token");
  assert.match(html, /<canvas id="qr-canvas"/);
  assert.match(html, /getContext\("2d"\)/);
  assert.match(html, /"test-token"/);

  const matrix = encodeQrMatrix("2@sample-whatsapp-qr");
  assert.ok(matrix.size > 0);
  assert.equal(matrix.data.length, matrix.size * matrix.size);
  assert.ok(matrix.data.every((value) => value === 0 || value === 1));
});
