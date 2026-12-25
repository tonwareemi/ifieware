const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function isValidEmail(value) {
  return EMAIL_RE.test(String(value || "").trim());
}

export function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

// Admins write the email body in a rich-text editor, but the server still
// strips active content before anything is rendered into an outbound message.
export function sanitizeEmailHtml(input) {
  let html = String(input ?? "");

  // Drop dangerous elements together with their content.
  html = html.replace(
    /<\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|svg|math)\b[^>]*>[\s\S]*?<\s*\/\s*\1\s*>/gi,
    ""
  );
  // Drop self-closing or unclosed dangerous elements.
  html = html.replace(
    /<\s*\/?\s*(script|style|iframe|object|embed|form|input|button|textarea|select|meta|link|base|svg|math)\b[^>]*>/gi,
    ""
  );
  // Remove inline event handlers.
  html = html.replace(
    /\s(on[a-z]+)\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi,
    ""
  );
  // Remove javascript:/data:/vbscript: URLs from links and images.
  html = html.replace(
    /\s(href|src)\s*=\s*(?:"\s*(?:javascript|data|vbscript):[^"]*"|'\s*(?:javascript|data|vbscript):[^']*'|[^\s>]+)/gi,
    ""
  );
  // Drop HTML comments.
  html = html.replace(/<!--[\s\S]*?-->/g, "");
  return html.trim();
}

export function applyTemplate(template, recipient = {}, { htmlEscape = false } = {}) {
  const values = {
    name: recipient.name || "",
    email: recipient.email || "",
  };
  return String(template ?? "").replace(
    /\{\{\s*(name|email)\s*\}\}/gi,
    (_match, key) => {
      const value = values[String(key).toLowerCase()] || "";
      return htmlEscape ? escapeHtml(value) : value;
    }
  );
}

const ENTITIES = {
  amp: "&",
  lt: "<",
  gt: ">",
  quot: '"',
  apos: "'",
  nbsp: " ",
};

function decodeEntities(value) {
  return String(value)
    .replace(/&#(\d+);/g, (_match, code) => {
      const n = Number(code);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    })
    .replace(/&#x([0-9a-f]+);/gi, (_match, code) => {
      const n = parseInt(code, 16);
      return Number.isFinite(n) ? String.fromCodePoint(n) : "";
    })
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);
}

export function htmlToText(html) {
  let text = String(html ?? "");
  text = text.replace(/<\s*br\s*\/?>/gi, "\n");
  text = text.replace(/<\s*\/\s*(p|div|h[1-6]|li|tr|blockquote)\s*>/gi, "\n");
  text = text.replace(/<\s*li\b[^>]*>/gi, "• ");
  text = text.replace(/<\s*\/\s*(ul|ol)\s*>/gi, "\n");
  text = text.replace(/<[^>]+>/g, "");
  text = decodeEntities(text);
  text = text
    .split("\n")
    .map((line) => line.replace(/[ \t]+$/g, ""))
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
  return text;
}

export function normalizeRecipients(rows) {
  const byEmail = new Map();
  for (const row of rows || []) {
    const email = String(row?.email || "").trim();
    if (!isValidEmail(email)) continue;
    const key = email.toLowerCase();
    const existing = byEmail.get(key);
    const name = String(row?.name || "").trim();
    if (!existing) {
      byEmail.set(key, {
        email,
        name,
        role: row?.role || "user",
      });
    } else if (!existing.name && name) {
      existing.name = name;
    }
  }
  return [...byEmail.values()];
}

export function buildEmailDocument(bodyHtml, recipient = {}) {
  const base = String(process.env.FRONTEND_URL || "")
    .trim()
    .replace(/\/+$/, "");
  const accountLink = base ? `${base}/account` : "";
  const year = new Date().getFullYear();

  const footerLink = accountLink
    ? ` · <a href="${escapeHtml(accountLink)}" style="color:#4f6f51;text-decoration:underline;">Manage your account</a>`
    : "";

  return (
    `<!doctype html>` +
    `<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"></head>` +
    `<body style="margin:0;padding:0;background:#f4f6ed;">` +
    `<div style="background:#f4f6ed;padding:28px 12px;font-family:Arial,Helvetica,sans-serif;">` +
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;margin:0 auto;background:#fffefa;border:1px solid #e3e7da;border-radius:12px;border-collapse:separate;">` +
    `<tr><td style="padding:20px 28px;border-bottom:1px solid #e8ecdf;color:#243d33;font-size:21px;font-weight:700;letter-spacing:-0.4px;">` +
    `ifieware<span style="color:#779a66;">.</span>` +
    `</td></tr>` +
    `<tr><td style="padding:28px;color:#243d33;font-size:15px;line-height:1.7;">${bodyHtml}</td></tr>` +
    `<tr><td style="padding:16px 28px;border-top:1px solid #e8ecdf;color:#7b8674;font-size:11px;line-height:1.6;">` +
    `Sent by ifieware · © ${year} ifieware${footerLink}` +
    `</td></tr>` +
    `</table>` +
    `</div>` +
    `</body></html>`
  );
}

export function buildEmailText(bodyHtml) {
  return `${htmlToText(bodyHtml)}\n\n—\nSent by ifieware`;
}
