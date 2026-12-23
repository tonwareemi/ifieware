import { prisma } from "../lib/prisma.js";

// Returns the phone number to use for an appointment's WhatsApp message.
// The appointment's own phone takes precedence; otherwise fall back to the
// phone number saved on the linked client account.
export async function resolveAppointmentPhone(appt) {
  const direct = String(appt?.phone || "").trim();
  if (direct) return direct;
  if (!appt?.clientId) return "";
  try {
    const client = await prisma.client.findUnique({
      where: { id: appt.clientId },
    });
    return String(client?.phone || "").trim();
  } catch (error) {
    console.warn("Could not load client phone number:", error.message);
    return "";
  }
}
