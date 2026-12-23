// Converts common phone formats (e.g. "+234 801…", "0801…", "234801…")
// into the international digits used for WhatsApp JIDs.
export function normalizePhoneNumber(phone) {
  let digits = String(phone || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("00")) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0")) {
    // Nigerian local format: 08012345678 -> 2348012345678.
    digits = digits.length === 11 ? `234${digits.slice(1)}` : digits.slice(1);
  }
  return digits;
}

export function toWhatsAppJid(phone) {
  const digits = normalizePhoneNumber(phone);
  return digits ? `${digits}@s.whatsapp.net` : "";
}
