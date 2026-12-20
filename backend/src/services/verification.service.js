import { createHmac, randomInt, randomUUID } from "node:crypto";
import { Verification } from "../models/verification.model.js";
import { sendEmail, validAddress } from "./email.service.js";
import { ApiError } from "../utils/apierror.js";

function sign(...parts) {
  return createHmac("sha256", process.env.ACCESS_TOKEN_SECRET)
    .update(JSON.stringify(["RentEase:email-otp:v1", ...parts]))
    .digest("hex");
}
export function normalizeEmail(value) {
  if (!validAddress(value))
    throw new ApiError(400, "Enter a valid email address.");
  return value.trim().toLowerCase();
}
const cooldown = 60;
const lifetime = 600;

export async function issueCode(address, purpose, challengeId = randomUUID()) {
  const email = normalizeEmail(address);
  const code = randomInt(0, 1000000).toString().padStart(6, "0");
  const resetting = purpose.startsWith("reset:");
  const _id = sign(purpose, email);
  const now = Date.now();
  try {
    await Verification.updateOne(
      { _id, sentAt: { $lte: new Date(now - cooldown * 1000) } },
      {
        $set: {
          challengeId,
          digest: sign(_id, challengeId, code),
          attempts: 0,
          sentAt: new Date(now),
          expiresAt: new Date(now + lifetime * 1000),
        },
      },
      { upsert: true }
    );
  } catch (err) {
    if (err.code === 11000)
      throw new ApiError(
        429,
        "Please wait 60 seconds before requesting another code."
      );
    throw err;
  }
  try {
    await sendEmail(
      email,
      resetting ? "Password reset code" : "Verify your email",
      (resetting
        ? "Your RentEase password reset code is "
        : "Your RentEase verification code is ") +
        code +
        ".\n\nIt expires in 10 minutes. Only the newest code works. Do not share it with anyone. If you did not request this code, ignore this email."
    );
  } catch {
    await Verification.deleteOne({ _id, challengeId });
    throw new ApiError(
      503,
      "Could not send the verification code. Try again later."
    );
  }
  return { challengeId, expiresIn: lifetime, resendAfter: cooldown };
}

export async function consumeCode(address, purpose, { challengeId, otp }) {
  const email = normalizeEmail(address);
  if (
    typeof challengeId !== "string" ||
    challengeId.length !== 36 ||
    typeof otp !== "string" ||
    !/^\d{6}$/.test(otp)
  )
    throw new ApiError(400, "Verify your email with the six-digit code first.");
  const _id = sign(purpose, email);
  const active = {
    _id,
    challengeId,
    attempts: { $lt: 5 },
    expiresAt: { $gt: new Date() },
  };
  const digest = sign(_id, challengeId, otp);
  // Atomic deletion prevents two requests from redeeming the same code.
  const accepted = await Verification.findOneAndDelete({ ...active, digest });
  if (accepted) return;
  await Verification.updateOne(active, { $inc: { attempts: 1 } });
  throw new ApiError(
    400,
    "Incorrect or expired code. After five failed attempts, request a new code."
  );
}
