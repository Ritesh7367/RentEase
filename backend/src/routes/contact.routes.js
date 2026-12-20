import { Router } from "express";
import { rateLimit } from "express-rate-limit";
import {gmail,inbox} from "../services/email.service.js";
import { ApiResponse } from "../utils/ApiResponse.js";


const topics = new Set([
  "Booking",
  "Property listing",
  "Account",
  "Feedback",
  "Other",
]);

function contactMessage(body) {
  if (
    !body ||
    ![body.name, body.email, body.message].every(
      (x) => typeof x === "string" && x.trim()
    )
  )
    return null;
  const { topic } = body;
  const name = body.name.trim(),
    email = body.email.trim(),
    message = body.message.trim();
  if (
    !topics.has(topic) ||
    name.length > 80 ||
    email.length > 254 ||
    message.length > 800
  )
    return null;
  if (/[\r\n\0]/.test(body.name + body.email) || message.includes("\0"))
    return null;
  if (!/^[a-z0-9._%+'-]+@[a-z0-9-]+(?:\.[a-z0-9-]+)+$/i.test(email))
    return null;
  // Only the server controls delivery. The visitor's address is for replies.
  return {
    from: { name: "RentEase", address: inbox },
    to: inbox,
    replyTo: { address: email },
    subject: "[RentEase] " + topic + " enquiry",
    text: [
      "New RentEase contact form submission",
      "",
      "Name: " + name,
      "Email: " + email,
      "Topic: " + topic,
      "",
      message,
    ].join("\n"),
  };
}

export function createContactRouter(getTransport = gmail) {
  const router = Router();
  const limiter = rateLimit({
    windowMs: 15 * 60 * 1000,
    limit: 5,
    standardHeaders: "draft-7",
    legacyHeaders: false,
    message: {
      success: false,
      message: "Too many contact requests. Please try again in 15 minutes.",
    },
  });
  router.post("/", limiter, async (req, res) => {
    if (!req.is("application/json"))
      return res
        .status(415)
        .json({ success: false, message: "Please send a JSON request." });
    const mail = contactMessage(req.body);
    if (!mail)
      return res
        .status(400)
        .json({
          success: false,
          message: "Check your name, email address, topic and message.",
        });
    const transport = getTransport();
    if (!transport)
      return res
        .status(503)
        .json({
          success: false,
          message:
            "Contact form temporarily unavailable. Please email RentEase directly.",
        });
    try {
      const result = await transport.sendMail(mail);
      if (!result.accepted?.includes(inbox))
        throw new Error("Delivery rejected");
      return res.status(200).json(new ApiResponse(200, {}, "Message sent."));
    } catch (error) {
      console.error("Contact email failed:", error.code || "SMTP rejection");
      return res
        .status(502)
        .json({
          success: false,
          message:
            "Could not confirm delivery. Please try again later or email RentEase directly.",
        });
    }
  });
  return router;
}

export default createContactRouter();
