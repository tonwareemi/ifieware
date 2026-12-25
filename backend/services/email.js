import nodemailer from "nodemailer";

let transporter = null;
let transporterToken = null;

function getToken() {
  return String(process.env.CF_API_TOKEN || "").trim();
}

function getTransporter(token) {
  if (!transporter || transporterToken !== token) {
    transporter = nodemailer.createTransport({
      host: "smtp.mx.cloudflare.net",
      port: 465,
      secure: true, // implicit TLS
      auth: {
        user: "api_token",
        pass: token,
      },
    });
    transporterToken = token;
  }
  return transporter;
}

export function getEmailConfigError() {
  const token = getToken();
  if (!token) {
    return "Cloudflare Email Service not configured. Set CF_API_TOKEN in .env";
  }
  const from = String(process.env.CF_FROM || "").trim();
  if (!from) {
    return "Cloudflare Email Service not configured. Set CF_FROM in .env";
  }
  return "";
}

export async function sendEmail({ to, subject, text, html }) {
  const token = getToken();
  const configError = getEmailConfigError();
  if (configError) {
    return { sent: false, error: configError };
  }
  const from = String(process.env.CF_FROM || "").trim();

  try {
    const info = await getTransporter(token).sendMail({
      from,
      to,
      subject,
      text,
      html,
    });
    return { sent: true, messageId: info.messageId };
  } catch (error) {
    console.error("Email send error:", error);
    return { sent: false, error: error.message };
  }
}
