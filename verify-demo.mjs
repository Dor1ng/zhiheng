import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { requestFor } from "./app/endpoints.ts";
const formal = process.argv.includes("--formal");
const base = "http://127.0.0.1:3988";
if (
  await fetch(base).then(
    () => true,
    () => false,
  )
)
  throw Error("3988 已占用，请先关闭演示实例");
if (!process.env.DATABASE_URL) throw Error("需要独立的测试数据库");
const server = spawn(
  process.execPath,
  [
    "--import",
    "./mock-demo-mail.mjs",
    "node_modules/next/dist/bin/next",
    "start",
    "-H",
    "127.0.0.1",
    "-p",
    "3988",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      ZHIHENG_DEMO: formal ? "0" : "1",
      LOCAL_LOGIN: "true",
      TURNSTILE_SECRET: "",
      TURNSTILE_HOSTNAME: "",
      TURNSTILE_SITE_KEY: "",
      DEMO_EMAIL_LOGIN: "1",
      SMTP_HOST: "mock.invalid",
      SMTP_PORT: "465",
      SMTP_FROM: "mail@example.org",
      SMTP_USER: "test",
      SMTP_PASS: "test",
      OTP_SECRET: crypto.randomUUID(),
      DEMO_LOOPBACK: "1",
    },
  },
);
try {
  for (let i = 0; i < 80; i++) {
    if (server.exitCode != null) throw Error("演示进程提前结束");
    if (
      await fetch(base).then(
        (r) => r.ok,
        () => false,
      )
    )
      break;
    await delay(500);
  }
  process.env.OTP_OUTBOX = ".test-site/demo-outbox";
  const state = await fetch(base + "/api/session").then((r) => r.json());
  if (formal) {
    assert.equal(state.demo, false);
    assert.equal(state.simulation, false);
    assert.equal(state.emailLogin, true);
    let cookie = "";
    async function check(op, args, status, headers = {}) {
      const { path, options } = requestFor(op, args);
      const res = await fetch(base + path, {
        ...options,
        headers: { ...options.headers, cookie, ...headers },
      });
      assert.equal(res.status, status, op);
      if (op === "login") {
        const raw = res.headers.get("set-cookie");
        for (const flag of [
          /^sid=/,
          /; Secure/i,
          /; HttpOnly/i,
          /SameSite=lax/i,
        ])
          assert.match(raw, flag);
        cookie = raw.split(";")[0];
      }
      return res.json();
    }
    await check("demo", { claim: true }, 403);
    await check("start", { confirm: true }, 415, {
      "Content-Type": "text/plain",
    });
    const email = crypto.randomUUID() + "@example.com";
    assert.deepEqual(await check("code", { email }, 200), { sent: true });
    const code = readFileSync(
      process.env.OTP_OUTBOX + "/" + email + ".txt",
      "utf8",
    );
    await check("login", { email, code }, 200);
    await check("logout", {}, 403, { "sec-fetch-site": "cross-site" });
    assert.equal((await check("state", {}, 200)).email, email);
    await check("order", { months: 1 }, 403);
    await check("orderStatus", { id: "test" }, 403);
    await check("pay", { orderId: "test" }, 403);
    await check("logout", {}, 200);
    await check("subscription", {}, 401);
    console.log("PASS formal production");
  } else {
    if (!state.demo || !state.emailLogin || !state.simulation)
      throw Error("双登录未启用");
    process.env.VERIFY_DEMO = "1";
    if (!process.argv.includes("--browser-only")) await import("./fixtures.mjs");
    process.env.TEST_URL = base;
    process.env.PROD_DEMO = "1";
    await import("./browser.mjs");
  }
} finally {
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
