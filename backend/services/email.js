import { Resend } from "resend";

let resend = null;

function getClient() {
  if (!resend) resend = new Resend(process.env.RESEND_API_KEY);
  return resend;
}

export async function sendEmail({ to, subject, text, html }) {
  if (!process.env.RESEND_API_KEY) {
    return { sent: false, error: "Resend not configured. Set RESEND_API_KEY in .env" };
  }
  try {
    await getClient().emails.send({
      from: process.env.RESEND_FROM || "Scheduly <onboarding@resend.dev>",
      to,
      subject,
      text,
      html,
    });
    return { sent: true };
  } catch (error) {
    console.error("Email send error:", error);
    return { sent: false, error: error.message };
  }
}
