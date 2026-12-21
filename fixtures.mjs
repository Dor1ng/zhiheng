import { requestFor } from "./app/endpoints.ts";
import { writeFileSync } from "node:fs";
import assert from "node:assert/strict";
const testing = process.env.VERIFY_DEMO === "1";
const base = testing ? "http://127.0.0.1:3988" : "http://127.0.0.1:3018";
async function create(paid) {
  let cookie = "";
  async function call(op, args = {}) {
    const { path, options } = requestFor(op, args);
    const r = await fetch(base + path, {
      ...options,
      redirect: "error",
      headers: { ...options.headers, cookie },
    });
    if (!r.ok) throw Error(op + " failed " + r.status);
    const set = r.headers.get("set-cookie");
    if (set) cookie = set.split(";")[0];
    return r.json();
  }
  assert.equal((await call("state")).demo, true);
  const {
    draft: { id },
  } = await call("start", { confirm: true });
  const answers = [0, 25, 0, 175, 80, 72, 0, 0, 2, 0, 0, 1, 2, 1, 2, 2];
  for (const [index, value] of answers.entries())
    await call("save", { id, index, value, version: index });
  await call("submit", { id, version: answers.length });
  await call("demo", { claim: true });
  const before = await call("report", { id });
  assert.ok(
    before.locked && !("full" in before) && !("period" in before.summary),
  );
  const { orderId } = await call("order", { months: 3 });
  if (paid) {
    const first = await call("pay", { orderId });
    assert.ok(first.member);
    assert.equal((await call("pay", { orderId })).until, first.until);
    assert.equal((await call("report", { id })).full.days, 112);
  }
  return { sessionId: cookie.split("=")[1], reportId: id, orderId };
}
const sessions = {
  base,
  created: new Date(),
  free: await create(false),
  paid: await create(true),
};
if (!testing)
  writeFileSync(".demo-sessions.json", JSON.stringify(sessions, null, 2), {
    mode: 0o600,
  });
console.log("PASS free / paid demo sessions");
