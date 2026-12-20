import { test } from "node:test";
import assert from "node:assert/strict";
import { once } from "node:events";
import express from "express";
import { createContactRouter } from "../src/routes/contact.routes.js";

const valid = {
  name: "Demo Visitor",
  email: "visitor@example.org",
  topic: "Property listing",
  message: "Can I add a photo?",
};
async function setup(t, getTransport) {
  const app = express();
  app.use(express.json());
  app.use("/api/v1/contact", createContactRouter(getTransport));
  const server = app.listen(0, "127.0.0.1");
  await once(server, "listening");
  t.after(() => server.close());
  return async (data) =>
    fetch("http://127.0.0.1:" + server.address().port + "/api/v1/contact", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(data),
    });
}
test("only the configured inbox receives mail and reply goes to the visitor", async (t) => {
  const sent = [];
  const send = await setup(t, () => ({
    sendMail: async (mail) => {
      sent.push(mail);
      return { accepted: [mail.to] };
    },
  }));
  const res = await send({
    ...valid,
    to: "other@example.org",
    bcc: "other@example.org",
  });
  assert.equal(res.status, 200);
  assert.equal((await res.json()).success, true);
  assert.equal(sent.length, 1);
  assert.equal(sent[0].to, "riteshss452@gmail.com");
  assert.equal(sent[0].bcc, undefined);
  assert.equal(sent[0].replyTo.address, valid.email);
  assert.ok(sent[0].text.includes(valid.message));
  assert.ok(sent[0].subject.includes(valid.topic));
});
test("rejects malformed fields and throttles submissions", async (t) => {
  const send = await setup(t, () => {
    throw Error("Should not create transport");
  });
  for (const invalid of [
    { message: "  " },
    { email: "x@y.co\r\nBcc:test@example.com" },
    { name: ["a"] },
    { topic: "Fake" },
    { message: "a".repeat(801) },
  ]) {
    assert.equal((await send({ ...valid, ...invalid })).status, 400);
  }
  assert.equal((await send(valid)).status, 429);
});
test("missing credentials or rejected mail never reports success", async (t) => {
  let transport = null;
  const send = await setup(t, () => transport);
  assert.equal((await send(valid)).status, 503);
  transport = { sendMail: async () => ({ accepted: [] }) };
  assert.equal((await send(valid)).status, 502);
  transport = {
    sendMail: async () => {
      throw Error("sensitive provider details");
    },
  };
  const result = await send(valid);
  assert.equal(result.status, 502);
  assert.doesNotMatch(await result.text(), /sensitive provider details/);
});
