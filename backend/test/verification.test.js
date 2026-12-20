import test from "node:test";
import assert from "node:assert/strict";
import nodemailer from "nodemailer";
import { Verification } from "../src/models/verification.model.js";
import { User } from "../src/models/user.model.js";
import {
  issueCode,
  consumeCode,
} from "../src/services/verification.service.js";
import {
  notifyBooking,
  notifyUser,
} from "../src/services/notifications.service.js";

test("email codes and notifications with isolated storage and mail", async (t) => {
  process.env.ACCESS_TOKEN_SECRET = "local-test-secret";
  process.env.CONTACT_GMAIL_APP_PASSWORD = "test-only";
  const sent = [];
  const address = "tenant@example.org";
  const store = new Map();
  let available = true;
  t.mock.method(nodemailer, "createTransport", () => ({
    sendMail: async (mail) => {
      if (!available) throw Error("offline");
      sent.push(mail);
      return { accepted: [mail.to.address] };
    },
  }));
  const active = (q, row) =>
    row &&
    row.challengeId === q.challengeId &&
    row.expiresAt > q.expiresAt.$gt &&
    row.attempts < q.attempts.$lt;
  t.mock.method(Verification, "updateOne", async (q, u) => {
    const row = store.get(q._id);
    if (u.$set) {
      if (row && row.sentAt > q.sentAt.$lte)
        throw Object.assign(Error("cooldown"), { code: 11000 });
      store.set(q._id, { ...u.$set });
    } else if (active(q, row)) row.attempts += u.$inc.attempts;
  });
  t.mock.method(Verification, "deleteOne", async (q) => store.delete(q._id));
  t.mock.method(Verification, "findOneAndDelete", async (q) => {
    const row = store.get(q._id);
    if (active(q, row) && row.digest === q.digest) {
      store.delete(q._id);
      return row;
    }
  });
  const getCode = async () => {
    const result = await issueCode(address, "register");
    assert.deepEqual(Object.keys(result).sort(), [
      "challengeId",
      "expiresIn",
      "resendAfter",
    ]);
    return { ...result, otp: sent.at(-1).text.match(/\d{6}/)[0] };
  };
  const redeem = (payload) => consumeCode(address, "register", payload);
  const row = () => Array.from(store.values())[0];
  const first = await getCode();
  assert.equal(row().digest.length, 64);
  await assert.rejects(getCode, { statuscode: 429 });
  await assert.rejects(consumeCode("other@example.org", "register", first));
  await assert.rejects(consumeCode(address, "profile:123", first));
  await assert.rejects(redeem({ ...first, otp: undefined }));
  const wrong = first.otp === "000000" ? "000001" : "000000";
  for (let i = 0; i < 5; i++)
    await assert.rejects(redeem({ ...first, otp: wrong }));
  await assert.rejects(redeem(first));
  row().sentAt = new Date(0);
  const second = await getCode();
  await assert.rejects(redeem(first));
  row().expiresAt = new Date(0);
  await assert.rejects(redeem(second));
  row().sentAt = new Date(0);
  const fresh = await getCode();
  const results = await Promise.allSettled([redeem(fresh), redeem(fresh)]);
  assert.equal(results.filter((r) => r.status === "fulfilled").length, 1);
  available = false;
  await assert.rejects(getCode, { statuscode: 503 });
  assert.equal(store.size, 0);
  available = true;
  t.mock.method(User, "findById", (id) => ({
    select: () => ({
      lean: async () => ({
        email: id + "@example.org",
        emailVerified: id !== "legacy",
      }),
    }),
  }));
  sent.length = 0;
  await notifyUser("legacy", "Example", "Example");
  assert.equal(sent.length, 0);
  for (const status of [
    "pending",
    "approved",
    "rejected",
    "cancelled",
    "completed",
  ]) {
    await notifyBooking({
      status,
      tenant: "tenant",
      owner: "owner",
      startDate: new Date(),
      endDate: new Date(),
      _id: "example",
    });
    assert.deepEqual(
      sent
        .splice(0)
        .map((m) => m.to.address)
        .sort(),
      ["owner@example.org", address]
    );
  }
});
