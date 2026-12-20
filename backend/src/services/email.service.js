import nodemailer from "nodemailer";

export const inbox = "riteshss452@gmail.com";

export function gmail() {
  const pass = process.env.CONTACT_GMAIL_APP_PASSWORD?.replace(/\s/g, "");
  if (!pass) return null;
  return nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: { user: inbox, pass },
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 20000,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
}

export function validAddress(value) {
  if (typeof value !== "string" || value.length > 254 || /[\r\n\0]/.test(value))
    return false;
  const address = value.trim();
  const [local] = address.split("@");
  return (
    local.length <= 64 &&
    !local.startsWith(".") &&
    !local.endsWith(".") &&
    !address.includes("..") &&
    /^[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(address)
  );
}

export async function sendEmail(address, subject, text) {
  if (!validAddress(address)) throw new Error("Invalid recipient");
  const transport = gmail();
  if (!transport) throw new Error("Mail not configured");
  const result = await transport.sendMail({
    from: { name: "RentEase", address: inbox },
    to: { address },
    subject: "[RentEase] " + subject,
    text: text + "\n\nRentEase",
  });
  if (!result.accepted?.includes(address)) throw new Error("Mail rejected");
}
