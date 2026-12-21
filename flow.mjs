import { cpSync, mkdirSync } from "node:fs";
mkdirSync(".test-site", { recursive: true });
for (const file of [
  "app",
  "public",
  "health.ts",
  "tsconfig.json",
  "package.json",
])
  cpSync(file, ".test-site/" + file, { recursive: true });
import { requestFor } from "./app/endpoints.ts";
import { PrismaClient } from "@prisma/client";
const db = new PrismaClient();
import { spawn } from "node:child_process";
import assert from "node:assert/strict";
import { setTimeout as sleep } from "node:timers/promises";
const url = "http://127.0.0.1:3987";
const server = spawn(
  process.execPath,
  [
    "node_modules/next/dist/bin/next",
    "dev",
    ".test-site",
    "--webpack",
    "-H",
    "127.0.0.1",
    "-p",
    "3987",
  ],
  { env: { ...process.env, LOCAL_LOGIN: "true" }, stdio: "inherit" },
);
let cookie = "";
async function call(op, body = {}, status = 200) {
  const { path, options } = requestFor(op, body);
  const res = await fetch(url + path, {
    ...options,
    headers: { ...options.headers, cookie },
  });
  const data = await res.json();
  assert.equal(res.status, status, JSON.stringify(data));
  if (res.headers.has("set-cookie"))
    cookie = res.headers.get("set-cookie").split(";")[0];
  return data;
}
try {
  for (let i = 0; i < 80; i++) {
    await sleep(500);
    if (
      await fetch(url).then(
        () => true,
        () => false,
      )
    )
      break;
  }
  await call("subscription", {}, 401);
  await call("state");
  await call("demo", { claim: true }, 403);
  await call("order", { months: 1 }, 401);
  await call("start", { confirm: "false" }, 400);
  await call("start", { confirm: true, member: true }, 400);
  assert.equal(
    (
      await fetch(url + "/api/assessments", {
        method: "POST",
        headers: { cookie, "content-type": "application/json" },
        body: "{",
      })
    ).status,
    400,
  );
  await call("pay", { orderId: "fake" }, 401);
  let { draft } = await call("start", { confirm: true });
  const id = draft.id;
  await call("save", { id, index: 1, value: 25, version: 0 }, 400);
  const conflict = await Promise.all(
    [0, 1].map((value) =>
      fetch(url + "/api/assessments/" + id + "/answers", {
        method: "PATCH",
        headers: { cookie, "content-type": "application/json" },
        body: JSON.stringify({ index: 0, value, version: 0 }),
      }),
    ),
  );
  assert.deepEqual(conflict.map((r) => r.status).sort(), [200, 409]);
  await call("save", { id, index: 1, value: 17, version: 1 }, 400);
  await call("save", { id, index: 1, value: "25", version: 1 }, 400);
  await call("submit", { id, version: 1 }, 400);
  const values = [0, 25, 0, 175, 80, 72, 0, 0, 2, 2, 3, 3, 3, 3, 2, 1];
  for (const [index, value] of values.entries()) {
    if ([1, 3, 4, 5].includes(index)) {
      for (const invalid of [null, {}, -2, 0, 9999, "123", "NaN", 1.11])
        await call(
          "save",
          { id, index, value: invalid, version: index + 1 },
          400,
        );
      if (index === 5)
        await call("save", { id, index, value: 90, version: index + 1 }, 400);
    }
    if (index === 5)
      await call(
        "save",
        { id, index, value, version: index + 1, weeks: 105 },
        400,
      );
    await call("save", {
      id,
      index,
      value,
      version: index + 1,
      ...(index === 5 ? { weeks: 8 } : {}),
    });
    if (index === 5) assert.equal((await call("state")).draft.weeks, 8);
    if (index === 3)
      assert.equal((await call("state")).draft.answers[index], value);
  }
  await call("save", { id, index: 2, value: 1, version: 0 }, 409);
  let data = await call("submit", { id, version: 17 });
  function locked(report) {
    assert.ok(report.locked && report.message);
    assert.ok(!("full" in report));
    for (const key of [
      "curve",
      "intake",
      "bmr",
      "tdee",
      "days",
      "dateOfGoal",
      "factor",
      "timing",
      "referenceDate",
      "reference",
      "plan",
      "habits",
      "cards",
      "rate",
    ])
      assert.ok(!JSON.stringify(report).includes('"' + key + '":'), key);
    assert.ok(!("date" in report.summary));
  }
  locked(data.history[0]);
  await call("submit", { id, version: 17 }, 409);
  assert.equal((await call("reports")).history.length, 1);
  locked(await call("report", { id }));
  const email = crypto.randomUUID() + "@example.org";
  const { code } = await call("code", { email });
  await call("login", { email, code: "invalid", claim: true }, 400);
  const guestCookie = cookie;
  await call("login", { email, code, claim: true });
  const ownerCookie = cookie;
  assert.notEqual(ownerCookie, guestCookie);
  cookie = guestCookie;
  await call("report", { id }, 401);
  cookie = ownerCookie;
  locked(await call("report", { id }));
  await call("order", { months: 0 }, 400);
  const { orderId } = await call("order", { months: 3 });
  await call("pay", { orderId: {} }, 400);
  cookie = "";
  await call("state");
  const other = crypto.randomUUID() + "@example.org";
  await call("login", {
    email: other,
    code: (await call("code", { email: other })).code,
  });
  await call("pay", { orderId }, 404);
  await call("report", { id }, 404);
  await call("deleteReport", { reportId: id }, 404);
  cookie = ownerCookie;
  data = await call("pay", { orderId });
  assert.ok((await call("report", { id })).full.curve.length > 0);
  assert.equal((await call("subscription")).member, true);
  assert.equal(data.history[0].full.days, 112);
  assert.equal(data.history[0].full.timing.short, true);
  assert.equal((await call("pay", { orderId })).until, data.until);
  const renewal = await call("order", { months: 1 });
  assert.ok(
    (await call("pay", { orderId: renewal.orderId })).until > data.until,
  );
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  await db.subscription.update({
    where: { uid: user.id },
    data: { until: new Date(0) },
  });
  locked(await call("report", { id }));
  assert.equal((await call("subscription")).member, false);
  await call("pay", { orderId: (await call("order", { months: 1 })).orderId });
  assert.equal((await call("logout")).history.length, 0);
  const reportId = data.history[0].id;
  await call("deleteReport", { reportId }, 404);
  const again = await call("code", { email });
  assert.equal(
    (await call("login", { email, code: again.code })).history.length,
    1,
  );
  assert.equal((await call("deleteReport", { reportId })).history.length, 0);
  assert.equal((await call("state")).member, true);
  await call("deleteReport", { reportId }, 404);
  if (process.env.BROWSER_TEST) {
    process.env.TEST_URL = url;
    await import("./browser.mjs");
  }
  console.log("PASS assessment / login / payment / logout");
} finally {
  server.kill();
  await db.$disconnect();
}
