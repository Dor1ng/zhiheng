import { cleanup } from "./deploy/cleanup.mjs";
import { authenticate, human, limit } from "./app/auth.ts";
import nodemailer from "nodemailer";
if (
  ![
    "postgresql://postgres:localdev@127.0.0.1:55437/postgres",
    "postgresql://postgres:localtest@localhost:5432/postgres",
  ].includes(process.env.DATABASE_URL)
)
  throw Error("仅允许使用隔离的测试数据库");
import { readFileSync } from "node:fs";
import { resolve } from "node:path";
process.env.OTP_OUTBOX = resolve(".test-site/outbox");
async function receive(email) {
  assert.deepEqual(await call("code", { email }), { sent: true });
  return readFileSync(resolve(process.env.OTP_OUTBOX, email + ".txt"), "utf8");
}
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
  // Replay the additive migration against disposable pre-0003 rows.
  await db.$transaction(async (tx) => {
    await tx.$executeRaw`CREATE TEMP TABLE "Order" (id TEXT PRIMARY KEY, uid TEXT NOT NULL, months INT NOT NULL, paid BOOLEAN NOT NULL) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "Assessment" (version INT NOT NULL) ON COMMIT DROP`;
    await tx.$executeRaw`CREATE TEMP TABLE "Challenge" (attempts INT NOT NULL) ON COMMIT DROP`;
    await tx.$executeRaw`INSERT INTO "Order" VALUES ('a','user',1,true), ('b','user',3,false)`;
    const migration = readFileSync(
      "prisma/migrations/0003_order_audit/migration.sql",
      "utf8",
    );
    for (const sql of migration.split(";").map((s) => s.trim())) {
      if (sql && sql !== "BEGIN" && sql !== "COMMIT")
        await tx.$executeRawUnsafe(sql);
    }
    const rows =
      await tx.$queryRaw`SELECT id, paid, "createdAt", "paidAt" FROM "Order" ORDER BY id`;
    assert.deepEqual(rows, [
      { id: "a", paid: true, createdAt: null, paidAt: null },
      { id: "b", paid: false, createdAt: null, paidAt: null },
    ]);
  });
  for (const [sql, constraint] of [
    [
      `INSERT INTO "Order" (id,uid,months) VALUES ('invalid','invalid',2)`,
      "Order_months_check",
    ],
    [
      `INSERT INTO "Order" (id,uid,months,"paidAt") VALUES ('invalid','invalid',1,now())`,
      "Order_paidAt_check",
    ],
    [
      `INSERT INTO "Assessment" (id,uid,version,answers) VALUES ('invalid','invalid',-1,'[]')`,
      "Assessment_version_check",
    ],
    [
      `INSERT INTO "Challenge" VALUES ('invalid','test',-1,now())`,
      "Challenge_attempts_check",
    ],
  ]) {
    await assert.rejects(db.$executeRawUnsafe(sql), new RegExp(constraint));
  }
  console.log("PASS legacy order migration and SQL constraints");
  await db.quota.deleteMany();
  const scope = crypto.randomUUID();
  const hits = await Promise.allSettled(
    Array.from({ length: 8 }, () => limit(db, scope, "test", 3)),
  );
  assert.equal(hits.filter((h) => h.status === "fulfilled").length, 3);
  assert.ok(
    hits
      .filter((h) => h.status === "rejected")
      .every((h) => h.reason.status === 429),
  );
  Object.assign(process.env, {
    TURNSTILE_SECRET: "test",
    TURNSTILE_SITE_KEY: "test",
    TURNSTILE_HOSTNAME: "example.org",
    SMTP_HOST: "example.org",
    SMTP_FROM: "verify@example.org",
    SMTP_USER: "test",
    SMTP_PASS: "test",
    SMTP_PORT: "465",
    OTP_SECRET: crypto.randomUUID(),
  });
  await assert.rejects(human("start", null), { status: 403 });
  const original = nodemailer.createTransport;
  const target = crypto.randomUUID() + "@example.org";
  try {
    let sent;
    nodemailer.createTransport = (options) => ({
      sendMail: async (mail) => {
        assert.ok(options.secure);
        sent = mail;
      },
    });
    await authenticate(db, "test", false, target, true);
    assert.equal(sent.to, target);
    const proof = await authenticate(
      db,
      "test",
      false,
      target,
      false,
      sent.text.match(/\d{6}/)[0],
    );
    assert.equal(
      (await db.challenge.findUniqueOrThrow({ where: { email: target } }))
        .digest,
      proof.digest,
    );
    nodemailer.createTransport = () => ({
      sendMail: async () => {
        throw Error("mock failure");
      },
    });
    const bad = crypto.randomUUID() + "@example.org";
    await assert.rejects(authenticate(db, "test", false, bad, true), {
      status: 502,
    });
    assert.equal(await db.challenge.count({ where: { email: bad } }), 0);
  } finally {
    nodemailer.createTransport = original;
  }
  const before = [await db.user.count(), await db.session.count()];
  await call("state");
  await call("state");
  assert.equal(cookie, "");
  assert.deepEqual([await db.user.count(), await db.session.count()], before);
  const lockedEmail = crypto.randomUUID() + "@example.org";
  const valid = await receive(lockedEmail);
  await call("code", { email: lockedEmail }, 429);
  for (let i = 0; i < 5; i++)
    await call(
      "login",
      { email: lockedEmail, code: valid === "000000" ? "111111" : "000000" },
      400,
    );
  await call("login", { email: lockedEmail, code: valid }, 400);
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
  const code = await receive(email);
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
  const pending = await call("orderStatus", { id: orderId });
  assert.equal(pending.status, "PENDING");
  assert.equal(pending.paidAt, null);
  assert.ok(Date.parse(pending.createdAt));
  assert.equal(pending.months, 3);
  await call("pay", { orderId: {} }, 400);
  cookie = "";
  await call("state");
  const other = crypto.randomUUID() + "@example.org";
  await call("login", {
    email: other,
    code: await receive(other),
  });
  await call("pay", { orderId }, 404);
  await call("orderStatus", { id: orderId }, 404);
  await call("report", { id }, 404);
  await call("deleteReport", { reportId: id }, 404);
  cookie = ownerCookie;
  async function racePayments(orders) {
    const results = await Promise.all(
      orders.map(async ({ orderId }) => {
        const { path, options } = requestFor("pay", { orderId });
        const res = await fetch(url + path, {
          ...options,
          headers: { ...options.headers, cookie },
        });
        assert.ok([200, 409].includes(res.status), String(res.status));
        return res.status === 409 ? null : res.json();
      }),
    );
    assert.ok(results.some(Boolean));
    for (const [i, result] of results.entries()) {
      if (!result)
        results[i] = await call("pay", { orderId: orders[i].orderId });
    }
    return results;
  }
  const callbacks = await racePayments([{ orderId }, { orderId }]);
  const paid = await call("orderStatus", { id: orderId });
  assert.equal(paid.status, "PAID");
  assert.ok(Date.parse(paid.paidAt));
  [data] = callbacks;
  assert.equal(callbacks[1].until, data.until);
  assert.ok((await call("report", { id })).full.curve.length > 0);
  assert.equal((await call("subscription")).member, true);
  assert.equal(data.history[0].full.days, 112);
  assert.equal(data.history[0].full.timing.short, true);
  assert.equal((await call("pay", { orderId })).until, data.until);
  assert.deepEqual(await call("orderStatus", { id: orderId }), paid);
  const renewal = await call("order", { months: 1 });
  assert.ok(
    (await call("pay", { orderId: renewal.orderId })).until > data.until,
  );
  const user = await db.user.findUniqueOrThrow({ where: { email } });
  const anchor = new Date("2096-01-31T12:00:00Z");
  await db.subscription.update({
    where: { uid: user.id },
    data: { until: anchor },
  });
  const jan = await call("order", { months: 1 });
  await racePayments([jan, jan]);
  assert.equal((await call("subscription")).until, "2096-02-29T12:00:00.000Z");
  const orders = [
    await call("order", { months: 1 }),
    await call("order", { months: 3 }),
  ];
  await racePayments(orders);
  assert.equal((await call("subscription")).until, "2096-06-29T12:00:00.000Z");
  await db.subscription.update({
    where: { uid: user.id },
    data: { until: new Date(0) },
  });
  locked(await call("report", { id }));
  assert.equal((await call("subscription")).member, false);
  await call("pay", { orderId: (await call("order", { months: 1 })).orderId });
  assert.equal((await call("logout")).history.length, 0);
  const reportId = data.history[0].id;
  await call("deleteReport", { reportId }, 401);
  await db.quota.deleteMany({ where: { key: { startsWith: "cooldown:" } } });
  const old = await db.session.create({
    data: { uid: user.id, expires: new Date(Date.now() + 60000) },
  });
  const again = await receive(email);
  assert.equal(
    (await call("login", { email, code: again, recover: true })).history.length,
    1,
  );
  assert.equal(await db.session.findUnique({ where: { id: old.id } }), null);
  await call("login", { email, code: again }, 400);
  const orphan = await db.user.create({
    data: {
      email: crypto.randomUUID() + "@demo.invalid",
      sessions: { create: { expires: new Date(0) } },
      records: { create: { answers: [], report: { create: { result: {} } } } },
      orders: { create: { paid: true, months: 1 } },
      subscription: { create: { until: new Date() } },
    },
  });
  await db.assessment.upsert({
    where: { draft: user.id },
    create: { uid: user.id, draft: user.id, answers: [], updated: new Date(0) },
    update: { updated: new Date(0) },
  });
  assert.ok((await cleanup(db)).temporaryBatch > 0);
  assert.ok(await db.user.findUnique({ where: { id: orphan.id } }));
  await cleanup(db, true);
  assert.equal(await db.user.findUnique({ where: { id: orphan.id } }), null);
  assert.equal(
    await db.assessment.findUnique({ where: { draft: user.id } }),
    null,
  );
  assert.equal((await call("state")).history.length, 1);
  console.log(
    "PASS quotas, SMTP mock, recovery, cleanup preview and retention",
  );
  assert.equal((await call("deleteReport", { reportId })).history.length, 0);
  assert.equal((await call("state")).member, true);
  await call("deleteReport", { reportId }, 404);
  for (const keep of ["account", "guest"]) {
    const account = (await call("start", { confirm: true })).draft;
    await call("logout");
    const guest = (await call("start", { confirm: true })).draft;
    await db.quota.deleteMany({ where: { key: { startsWith: "cooldown:" } } });
    const credentials = { email, code: await receive(email), claim: true };
    await call("login", credentials, 400);
    assert.equal((await call("state")).draft.id, guest.id);
    const merged = await call("login", { ...credentials, keep });
    assert.equal(merged.draft.id, keep === "account" ? account.id : guest.id);
    assert.equal(merged.member, true);
    await db.assessment.delete({ where: { draft: user.id } });
  }
  if (process.env.BROWSER_TEST) {
    process.env.TEST_URL = url;
    await import("./browser.mjs");
  }
  console.log("PASS assessment / login / payment / logout");
} finally {
  server.kill();
  await db.$disconnect();
}
