import { createHmac, randomUUID } from "node:crypto";
import bcrypt from "bcrypt";
import jwt from "jsonwebtoken";
import { User } from "../models/user.model.js";
import { ApiError } from "../utils/apierror.js";
import { ApiResponse } from "../utils/ApiResponse.js";
import { asyncHandler } from "../utils/asyncHandler.js";
import {
  normalizeEmail,
  issueCode,
  consumeCode,
} from "../services/verification.service.js";
import { notifyUser } from "../services/notifications.service.js";
import { getIO } from "../socket/socket.js";

const purpose = (user) => "reset:" + user._id + ":" + user.sessionVersion;
const audience = "rentease-password-reset";
function resetKey(user) {
  return createHmac("sha256", process.env.ACCESS_TOKEN_SECRET)
    .update(
      JSON.stringify([audience, user.email, user.password, user.sessionVersion])
    )
    .digest();
}
const invalidCode = () =>
  new ApiError(
    400,
    "Incorrect or expired code. After five failed attempts, request a new code."
  );
const invalidGrant = () =>
  new ApiError(
    400,
    "This reset has expired or was already used. Request a new code."
  );

// Keep account lookup and delivery outside the public response path.
async function dispatch(email, challengeId) {
  const user = await User.findOne({ email, isBlocked: false }).select(
    "_id sessionVersion"
  );
  if (user) await issueCode(email, purpose(user), challengeId);
}
export const requestReset = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const challengeId = randomUUID();
  void dispatch(email, challengeId).catch(() =>
    console.error("Password reset code delivery failed")
  );
  res
    .status(202)
    .json(
      new ApiResponse(
        202,
        { challengeId, resendAfter: 60, expiresIn: 600 },
        "If the account is eligible, a reset code will be emailed."
      )
    );
});

export const verifyReset = asyncHandler(async (req, res) => {
  const email = normalizeEmail(req.body?.email);
  const user = await User.findOne({ email, isBlocked: false });
  if (!user) throw invalidCode();
  await consumeCode(email, purpose(user), req.body);
  const resetToken = jwt.sign({}, resetKey(user), {
    algorithm: "HS256",
    audience,
    subject: String(user._id),
    expiresIn: "5m",
    jwtid: randomUUID(),
  });
  res
    .set("Cache-Control", "no-store")
    .json(new ApiResponse(200, { resetToken }, "Code verified."));
});

export const finishReset = asyncHandler(async (req, res) => {
  const { email, resetToken, newPassword } = req.body || {};
  if (
    typeof newPassword !== "string" ||
    !newPassword.trim() ||
    newPassword.length < 8 ||
    Buffer.byteLength(newPassword, "utf8") > 72
  )
    throw new ApiError(400, "Use at least 8 characters and at most 72 bytes.");
  if (typeof resetToken !== "string" || resetToken.length > 1024)
    throw invalidGrant();
  const user = await User.findOne({
    email: normalizeEmail(email),
    isBlocked: false,
  });
  if (!user) throw invalidGrant();
  try {
    jwt.verify(resetToken, resetKey(user), {
      algorithms: ["HS256"],
      audience,
      subject: String(user._id),
    });
  } catch {
    throw invalidGrant();
  }
  if (await user.isPasswordCorrect(newPassword))
    throw new ApiError(
      400,
      "Choose a password different from your current one."
    );
  // updateOne bypasses the save hook. Hash here and match the old hash so only one concurrent reset can succeed.
  const password = await bcrypt.hash(newPassword, 10);
  const result = await User.updateOne(
    {
      _id: user._id,
      email: user.email,
      password: user.password,
      isBlocked: false,
    },
    {
      $set: { password, emailVerified: true },
      $inc: { sessionVersion: 1 },
      $unset: { refreshToken: 1 },
    }
  );
  if (result.modifiedCount !== 1) throw invalidGrant();
  try {
    getIO()
      .in("user:" + user._id)
      .disconnectSockets(true);
  } catch {
    console.error("Password reset socket disconnect failed");
  }
  void notifyUser(
    user._id,
    "Password reset successful",
    "Your RentEase password was reset and your previous sessions have been signed out. If this was not you, contact RentEase support immediately."
  );
  res
    .clearCookie("accessToken")
    .clearCookie("refreshToken")
    .json(new ApiResponse(200, {}, "Password reset. Sign in again."));
});
