import mongoose from "mongoose";

// A single active challenge per email and purpose. TTL cleanup is not an expiry check.
const schema = new mongoose.Schema(
  {
    _id: String,
    challengeId: { type: String, required: true },
    digest: { type: String, required: true },
    attempts: { type: Number, required: true },
    sentAt: { type: Date, required: true },
    expiresAt: { type: Date, required: true, expires: 0 },
  },
  { versionKey: false }
);

export const Verification = mongoose.model("EmailVerification", schema);
