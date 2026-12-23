import crypto from "node:crypto";
import express from "express";
import QRCode from "qrcode";
import {
  connectWhatsApp,
  getWhatsAppQrState,
  getWhatsAppStatus,
  isWhatsAppOwnNumber,
  sendWhatsAppJidMessage,
  sendWhatsAppMessage,
  waitForWhatsAppConnection,
} from "../services/whatsapp.js";
import { processDueWhatsAppReminders } from "../services/reminders.js";
import {
  getCareNotifyNumber,
  getLastTeamAlert,
} from "../services/whatsappAssistant.js";

const whatsappRouter = express.Router();

function safeEqual(a, b) {
  const left = Buffer.from(String(a));
  const right = Buffer.from(String(b));
  return left.length === right.length && crypto.timingSafeEqual(left, right);
}

function extractToken(req) {
  const header = req.get("authorization") || "";
  if (header.toLowerCase().startsWith("bearer ")) {
    return header.slice(7).trim();
  }
  const value =
    req.get("x-service-token") ||
    req.get("x-whatsapp-link-token") ||
    req.query.token ||
    "";
  return typeof value === "string" ? value : "";
}

function requireServiceToken(req, res, next) {
  const expected = process.env.WHATSAPP_SERVICE_TOKEN;
  if (!expected) {
    return res.status(503).json({
      error: "WHATSAPP_SERVICE_TOKEN is not configured on the server",
    });
  }
  if (!safeEqual(expected, extractToken(req))) {
    return res.status(401).json({ error: "Unauthorized" });
  }
  next();
}

export function encodeQrMatrix(text) {
  const created = QRCode.create(text, { errorCorrectionLevel: "M" });
  return {
    size: created.modules.size,
    data: Array.from(created.modules.data),
  };
}

// Self-contained HTML page that draws the live Baileys QR code on a canvas
// and polls the service until the linked-device session is accepted.
export function renderQrLinkPage(token) {
  const tokenScript = JSON.stringify(String(token ?? "")).replace(
    /</g,
    "\\u003c"
  );
  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>ifieware — Link WhatsApp</title>
  <style>
    :root { color-scheme: light; }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      min-height: 100vh;
      display: grid;
      place-items: center;
      padding: 24px;
      background: #f4f1e8;
      color: #1f2a22;
      font-family: ui-sans-serif, system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif;
    }
    .card {
      width: min(100%, 520px);
      background: #ffffff;
      border: 1px solid #d8d5c8;
      border-radius: 20px;
      padding: 28px;
      box-shadow: 0 18px 45px rgba(31, 42, 34, 0.10);
      text-align: center;
    }
    .badge {
      display: inline-flex;
      align-items: center;
      gap: 8px;
      padding: 6px 12px;
      border-radius: 999px;
      background: #eef3ea;
      color: #36523c;
      font-size: 12px;
      font-weight: 600;
      letter-spacing: 0.02em;
      text-transform: uppercase;
    }
    h1 {
      margin: 16px 0 8px;
      font-size: 24px;
      line-height: 1.2;
    }
    p {
      margin: 0;
      color: #556257;
      font-size: 14px;
      line-height: 1.55;
    }
    .qr-wrap {
      margin: 22px auto;
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 300px;
      padding: 8px;
      border-radius: 16px;
      background: #f8f7f2;
      border: 1px dashed #cbc8ba;
    }
    canvas {
      display: block;
      max-width: 100%;
      width: min(360px, 75vw);
      height: auto;
      image-rendering: pixelated;
      image-rendering: crisp-edges;
      border-radius: 6px;
    }
    .hidden { display: none !important; }
    #status {
      margin-top: 12px;
      font-size: 14px;
      font-weight: 600;
      color: #243329;
    }
    #hint {
      margin-top: 6px;
      font-size: 13px;
      color: #667268;
    }
    .success {
      margin: 22px auto;
      padding: 22px;
      border-radius: 16px;
      background: #eef5ed;
      color: #2d5236;
      font-size: 15px;
      font-weight: 600;
    }
  </style>
</head>
<body>
  <main class="card">
    <span class="badge">ifieware WhatsApp</span>
    <h1>Link your WhatsApp account</h1>
    <p>Open WhatsApp on your phone, go to <strong>Linked devices</strong>, tap <strong>Link a device</strong>, and scan this QR code.</p>
    <div id="qr-wrap" class="qr-wrap">
      <canvas id="qr-canvas" width="320" height="320" aria-label="WhatsApp QR code"></canvas>
    </div>
    <div id="success" class="success hidden">WhatsApp is linked and connected.</div>
    <div id="status">Starting WhatsApp connection...</div>
    <p id="hint" class="hidden">The QR code refreshes automatically. Keep this page open while scanning.</p>
  </main>
  <script>
    (() => {
      const token = ${tokenScript};
      const canvas = document.getElementById("qr-canvas");
      const qrWrap = document.getElementById("qr-wrap");
      const success = document.getElementById("success");
      const statusEl = document.getElementById("status");
      const hint = document.getElementById("hint");

      function setStatus(message, showHint) {
        statusEl.textContent = message;
        hint.classList.toggle("hidden", !showHint);
      }

      function drawQr(matrix) {
        const ctx = canvas.getContext("2d");
        const quiet = 4;
        const total = matrix.size + quiet * 2;
        const scale = Math.max(4, Math.floor(360 / total));
        const pixelSize = total * scale;
        canvas.width = pixelSize;
        canvas.height = pixelSize;
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, pixelSize, pixelSize);
        ctx.fillStyle = "#111a14";
        for (let y = 0; y < matrix.size; y += 1) {
          for (let x = 0; x < matrix.size; x += 1) {
            if (matrix.data[y * matrix.size + x]) {
              ctx.fillRect(
                (x + quiet) * scale,
                (y + quiet) * scale,
                scale,
                scale
              );
            }
          }
        }
      }

      async function poll() {
        try {
          const res = await fetch(
            "/link/qr?token=" + encodeURIComponent(token),
            { cache: "no-store" }
          );
          const data = await res.json().catch(() => null);
          if (!res.ok || !data) {
            setStatus((data && data.error) || "Could not load the QR code.", false);
          } else if (data.connected) {
            qrWrap.classList.add("hidden");
            hint.classList.add("hidden");
            success.classList.remove("hidden");
            setStatus("Connected", false);
            statusEl.classList.add("hidden");
            return;
          } else if (data.qr) {
            success.classList.add("hidden");
            statusEl.classList.remove("hidden");
            qrWrap.classList.remove("hidden");
            drawQr(data.qr);
            setStatus("Waiting for you to scan the QR code...", true);
          } else {
            success.classList.add("hidden");
            qrWrap.classList.remove("hidden");
            canvas.getContext("2d").clearRect(0, 0, canvas.width, canvas.height);
            setStatus("Generating a fresh QR code...", false);
          }
        } catch (error) {
          setStatus("Waiting for the WhatsApp service...", false);
        }
        setTimeout(poll, 2000);
      }

      poll();
    })();
  </script>
</body>
</html>`;
}

// Internal API used by the main backend to send WhatsApp messages.
whatsappRouter.post("/send", requireServiceToken, async (req, res) => {
  const { to, chatId, message, timeoutMs } = req.body || {};
  if (typeof message !== "string" || !message.trim()) {
    return res.status(400).json({ sent: false, error: "message is required" });
  }
  if (!to && !chatId) {
    return res
      .status(400)
      .json({ sent: false, error: "to or chatId is required" });
  }

  const numericTimeout = Number(timeoutMs);
  const waitMs =
    Number.isFinite(numericTimeout) && numericTimeout > 0
      ? Math.min(numericTimeout, 60000)
      : 10000;

  try {
    const result = chatId
      ? await sendWhatsAppJidMessage(String(chatId), message, waitMs)
      : await sendWhatsAppMessage(String(to), message, waitMs);
    return res.json(result);
  } catch (error) {
    return res.status(500).json({ sent: false, error: error.message });
  }
});

whatsappRouter.get("/status", requireServiceToken, (req, res) => {
  const notifyNumber = getCareNotifyNumber();
  return res.json({
    status: "ok",
    ...getWhatsAppStatus(),
    careNotifyConfigured: Boolean(notifyNumber),
    careNotifyNumber: notifyNumber
      ? `***${notifyNumber.slice(-4)}`
      : null,
    careNotifyIsSelf: Boolean(
      notifyNumber && isWhatsAppOwnNumber(notifyNumber)
    ),
    lastTeamAlert: getLastTeamAlert(),
  });
});

// Sends a test message to WHATSAPP_CARE_NOTIFY_NUMBER so deployment/team
// escalation delivery can be verified without waiting for a client issue.
whatsappRouter.post("/care/test-notification", requireServiceToken, async (req, res) => {
  const notifyNumber = getCareNotifyNumber();
  if (!notifyNumber) {
    return res.status(503).json({
      sent: false,
      error:
        "WHATSAPP_CARE_NOTIFY_NUMBER is not configured or invalid on the WhatsApp service",
    });
  }
  const message =
    typeof req.body?.message === "string" && req.body.message.trim()
      ? req.body.message.trim().slice(0, 2000)
      : "ifieware WhatsApp service test: team notifications are working.";
  try {
    const result = await sendWhatsAppMessage(notifyNumber, message);
    return res.status(result.sent ? 200 : 502).json({
      ...result,
      to: `***${notifyNumber.slice(-4)}`,
    });
  } catch (error) {
    return res.status(500).json({ sent: false, error: error.message });
  }
});

// Returns the current QR code as a module matrix for the HTML canvas page.
whatsappRouter.get("/link/qr", requireServiceToken, (req, res) => {
  const state = getWhatsAppQrState();
  let qr = null;
  if (state.qr) {
    try {
      qr = encodeQrMatrix(state.qr);
    } catch (error) {
      console.error("Could not encode WhatsApp QR code:", error.message);
    }
  }
  return res.json({
    status: "ok",
    connected: state.connected,
    qrGeneratedAt: state.qrGeneratedAt,
    qrPending: Boolean(state.qr),
    qr,
  });
});

// Runs the 24-hour and 1-hour appointment reminder sweep immediately. Useful
// for a manual run, a Render cron job, or testing.
whatsappRouter.post("/reminders/run", requireServiceToken, async (req, res) => {
  if (!getWhatsAppStatus().connected) {
    return res.status(503).json({
      error: "WhatsApp is not connected yet — wait for the QR code to be scanned",
    });
  }
  try {
    const result = await processDueWhatsAppReminders(new Date());
    return res.json({ status: "ok", ...result });
  } catch (error) {
    console.error("Manual WhatsApp reminder sweep failed:", error);
    return res.status(500).json({ error: error.message });
  }
});

// Opening /link?token=... in a browser returns a page that shows the QR code
// on an HTML canvas and polls for a fresh QR until the device is linked.
// Add ?format=json to get the original JSON response.
whatsappRouter.get("/link", requireServiceToken, async (req, res) => {
  if (req.query.format !== "json") {
    const connection = await connectWhatsApp();
    if (!connection.ok) {
      return res
        .status(500)
        .type("html")
        .send(
          renderQrLinkPage(extractToken(req))
            .replace(
              "Starting WhatsApp connection...",
              `WhatsApp connection error: ${String(connection.error || "unknown").replace(/[<>&]/g, "")}`
            )
        );
    }
    res.set("Cache-Control", "no-store");
    return res.type("html").send(renderQrLinkPage(extractToken(req)));
  }

  const requestedWait = Number(req.query.waitMs);
  const waitMs =
    Number.isFinite(requestedWait) && requestedWait > 0
      ? Math.min(requestedWait, 120000)
      : 55000;

  if (getWhatsAppStatus().connected) {
    return res.json({
      status: "connected",
      message: "WhatsApp is already linked and connected.",
      ...getWhatsAppStatus(),
    });
  }

  const connection = await connectWhatsApp();
  if (!connection.ok) {
    return res.status(500).json({ error: connection.error });
  }

  if (getWhatsAppStatus().connected) {
    return res.json({
      status: "connected",
      message: "WhatsApp linked successfully.",
      ...getWhatsAppStatus(),
    });
  }

  const result = await waitForWhatsAppConnection(waitMs);
  return res.json({
    status: result.connected ? "connected" : "timeout",
    qrPrintedToLogs: result.qrGenerated,
    message: result.connected
      ? "WhatsApp linked successfully."
      : "QR code printed to the service logs. Scan it with WhatsApp > Linked devices before it expires, or call this endpoint again.",
    ...getWhatsAppStatus(),
  });
});

export default whatsappRouter;
