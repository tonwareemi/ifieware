function getServiceConfig() {
  const baseUrl = String(process.env.WHATSAPP_SERVICE_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const token = String(process.env.WHATSAPP_SERVICE_TOKEN || "").trim();
  return { baseUrl, token };
}

function normalizePhoneNumber(value) {
  const digits = String(value || "").replace(/\D/g, "");
  if (digits.startsWith("00")) return digits.slice(2);
  return digits;
}

async function requestSend(payload) {
  const { baseUrl, token } = getServiceConfig();
  if (!baseUrl || !token) {
    return {
      sent: false,
      error:
        "WhatsApp service is not configured (WHATSAPP_SERVICE_URL and WHATSAPP_SERVICE_TOKEN are required)",
    };
  }

  const waitMs = Number(payload.timeoutMs);
  const serviceWaitMs =
    Number.isFinite(waitMs) && waitMs > 0 ? Math.min(waitMs, 60000) : 10000;
  const httpTimeoutMs = serviceWaitMs + 10000;

  try {
    const response = await fetch(`${baseUrl}/send`, {
      method: "POST",
      headers: {
        Authorization: `Bearer ${token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...payload, timeoutMs: serviceWaitMs }),
      signal: AbortSignal.timeout(httpTimeoutMs),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      return {
        sent: false,
        error:
          data?.error ||
          `WhatsApp service returned HTTP ${response.status}`,
      };
    }
    if (!data || typeof data !== "object") {
      return { sent: false, error: "Empty response from WhatsApp service" };
    }
    return data;
  } catch (error) {
    const isTimeout =
      error?.name === "TimeoutError" || error?.name === "AbortError";
    return {
      sent: false,
      error: isTimeout
        ? "WhatsApp service request timed out"
        : error?.message || "WhatsApp service request failed",
    };
  }
}

export async function sendWhatsAppJidMessage(jid, message, timeoutMs = 10000) {
  if (!jid || typeof jid !== "string") {
    return { sent: false, error: "No WhatsApp chat ID provided" };
  }
  if (!message) {
    return { sent: false, error: "No message provided" };
  }
  return requestSend({ chatId: jid, message: String(message), timeoutMs });
}

export async function sendWhatsAppMessage(phone, message, timeoutMs = 10000) {
  if (!phone) {
    return { sent: false, error: "No phone number provided" };
  }
  const digits = normalizePhoneNumber(phone);
  if (digits.length < 8 || digits.length > 15) {
    return { sent: false, error: "Invalid phone number" };
  }
  if (!message) {
    return { sent: false, error: "No message provided" };
  }
  return requestSend({ to: digits, message: String(message), timeoutMs });
}
