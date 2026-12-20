const CODE_VALID_AFTER_APPOINTMENT_MS = 60 * 60 * 1000;

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function formatDateLabel(dateStr) {
  if (!dateStr) return "";
  const d = new Date(`${dateStr}T00:00:00`);
  if (Number.isNaN(d.getTime())) return String(dateStr);
  return d.toLocaleDateString("en-US", {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function formatType(type) {
  const labels = {
    video: "Video call",
    phone: "Phone call",
    "in-person": "In person",
  };
  return labels[type] || String(type || "");
}

function formatMoney(amount, currency = "NGN") {
  const value = Number(amount) || 0;
  return `${currency} ${value.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`;
}

function accountUrl() {
  const base = String(process.env.FRONTEND_URL || "")
    .trim()
    .replace(/\/+$/, "");
  return base ? `${base}/account` : "";
}

function computeExpiryLabel(appt) {
  let expiry = appt.payment?.codeExpiresAt
    ? new Date(appt.payment.codeExpiresAt)
    : null;
  if (!expiry || Number.isNaN(expiry.getTime())) {
    const start = new Date(`${appt.date}T${appt.time}:00`);
    if (Number.isNaN(start.getTime())) return "";
    expiry = new Date(start.getTime() + CODE_VALID_AFTER_APPOINTMENT_MS);
  }
  return expiry.toLocaleString("en-US", {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

function detailRowsHtml(details) {
  return details
    .map(
      ([label, value]) =>
        `<tr>` +
        `<td style="padding:5px 12px 5px 0;color:#6b7a6e;vertical-align:top;white-space:nowrap;">${escapeHtml(label)}</td>` +
        `<td style="padding:5px 0;font-weight:600;color:#243329;">${escapeHtml(value)}</td>` +
        `</tr>`
    )
    .join("");
}

export function buildPaymentCodeEmail(appt, code) {
  const expiryLabel = computeExpiryLabel(appt);
  const amount = Number(appt.payment?.amount) || 0;
  const currency = appt.payment?.currency || "NGN";
  const amountLabel = amount > 0 ? formatMoney(amount, currency) : "";
  const dateLabel = formatDateLabel(appt.date);
  const typeLabel = formatType(appt.type);
  const reference = appt.payment?.reference || "";
  const link = accountUrl();
  const title = appt.title;

  const details = [
    ["Service", title],
    ["Date", dateLabel],
    ["Time", `${appt.time} (${appt.duration} minutes)`],
    ["Format", typeLabel],
  ];
  if (reference) details.push(["Payment reference", reference]);

  const paidPhrase = amountLabel
    ? `Your payment of ${amountLabel} for "${title}" was received successfully.`
    : `Your payment for "${title}" was received successfully.`;

  const steps = [
    "Keep this code safe. You can also view it anytime in your account.",
    "Give the code to your vendor when you attend your appointment.",
    "Your vendor enters the code to confirm you attended. Once verified, your vendor receives their payout.",
    expiryLabel
      ? `The code is valid until ${expiryLabel} (1 hour after the appointment start time). If it is not verified by then, your payment is refunded automatically.`
      : "The code stays valid until 1 hour after the appointment start time. If it is not verified by then, your payment is refunded automatically.",
  ];

  const text = [
    `Hi ${appt.client},`,
    "",
    `${paidPhrase} Your appointment is confirmed.`,
    "",
    "YOUR VERIFICATION CODE",
    code,
    "",
    "HOW TO USE YOUR CODE",
    ...steps.map((step, index) => `${index + 1}. ${step}`),
    "",
    "APPOINTMENT DETAILS",
    ...details.map(([label, value]) => `${label}: ${value}`),
    ...(link ? ["", `View your booking and code in your account: ${link}`] : []),
  ].join("\n");

  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#243329;line-height:1.6;max-width:600px;margin:0 auto;padding:8px;">` +
    `<h2 style="margin:0 0 12px;font-size:22px;color:#243329;">Payment received</h2>` +
    `<p style="margin:0 0 12px;">Hi <strong>${escapeHtml(appt.client)}</strong>,</p>` +
    `<p style="margin:0 0 18px;">${escapeHtml(paidPhrase)} Your appointment is confirmed.</p>` +
    `<div style="background:#edf3e4;border:1px solid #cfdcc3;border-radius:12px;padding:16px 18px;margin:0 0 20px;text-align:center;">` +
    `<div style="font-size:11px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#5f8060;margin-bottom:6px;">Your verification code</div>` +
    `<div style="font-size:30px;font-weight:700;letter-spacing:6px;color:#243329;">${escapeHtml(code)}</div>` +
    `</div>` +
    `<h3 style="margin:0 0 8px;font-size:16px;color:#243329;">How to use your code</h3>` +
    `<ol style="margin:0 0 20px;padding-left:20px;color:#3c4b3f;">` +
    steps.map((step) => `<li style="margin-bottom:6px;">${escapeHtml(step)}</li>`).join("") +
    `</ol>` +
    `<h3 style="margin:0 0 8px;font-size:16px;color:#243329;">Appointment details</h3>` +
    `<table style="border-collapse:collapse;margin:0 0 18px;font-size:14px;">${detailRowsHtml(details)}</table>` +
    (link
      ? `<p style="margin:0 0 12px;"><a href="${escapeHtml(link)}" style="color:#3f6b52;font-weight:600;">View your booking and code in your account</a></p>`
      : "") +
    `<p style="margin:0;font-size:12px;color:#6b7a6e;">If the vendor does not verify your code in time, your payment is refunded automatically.</p>` +
    `</div>`;

  return {
    subject: `Payment confirmed — your booking code is ${code}`,
    text,
    html,
  };
}

export function buildReminderEmail(appt) {
  const dateLabel = formatDateLabel(appt.date);
  const typeLabel = formatType(appt.type);
  const link = accountUrl();
  const notes = String(appt.notes || "").trim();

  const details = [
    ["Service", appt.title],
    ["Date", dateLabel],
    ["Time", `${appt.time} (${appt.duration} minutes)`],
    ["Format", typeLabel],
  ];
  if (notes) details.push(["Notes", notes]);

  const accountLine = link
    ? `If you have already paid, keep your 6-digit verification code handy for your vendor. You can also find it in your account: ${link}`
    : "If you have already paid, keep your 6-digit verification code handy for your vendor at your appointment.";

  const text = [
    `Hi ${appt.client},`,
    "",
    "This is a friendly reminder about your upcoming appointment:",
    "",
    ...details.map(([label, value]) => `${label}: ${value}`),
    "",
    accountLine,
    "",
    "We look forward to seeing you!",
  ].join("\n");

  const html =
    `<div style="font-family:Arial,Helvetica,sans-serif;color:#243329;line-height:1.6;max-width:600px;margin:0 auto;padding:8px;">` +
    `<h2 style="margin:0 0 12px;font-size:22px;color:#243329;">Appointment reminder</h2>` +
    `<p style="margin:0 0 12px;">Hi <strong>${escapeHtml(appt.client)}</strong>,</p>` +
    `<p style="margin:0 0 16px;">This is a friendly reminder about your upcoming appointment:</p>` +
    `<table style="border-collapse:collapse;margin:0 0 18px;font-size:14px;background:#f7f9f1;border-radius:10px;">` +
    `<tbody>${detailRowsHtml(details).replace(/padding:5px/g, "padding:8px")}</tbody>` +
    `</table>` +
    `<p style="margin:0 0 12px;">If you have already paid, keep your 6-digit verification code handy for your vendor at your appointment.</p>` +
    (link
      ? `<p style="margin:0 0 12px;"><a href="${escapeHtml(link)}" style="color:#3f6b52;font-weight:600;">View your booking in your account</a></p>`
      : "") +
    `<p style="margin:0;">We look forward to seeing you!</p>` +
    `</div>`;

  return {
    subject: `Reminder: ${appt.title} on ${dateLabel} at ${appt.time}`,
    text,
    html,
  };
}
