import { spawn } from "node:child_process";
import { setTimeout as delay } from "node:timers/promises";
import { once } from "node:events";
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
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3988"],
  {
    stdio: "inherit",
    env: { ...process.env, ZHIHENG_DEMO: "1", DEMO_LOOPBACK: "1" },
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
  process.env.VERIFY_DEMO = "1";
  await import("./fixtures.mjs");
  process.env.TEST_URL = base;
  process.env.PROD_DEMO = "1";
  await import("./browser.mjs");
} finally {
  if (server.exitCode === null) {
    const exited = once(server, "exit");
    server.kill();
    await exited;
  }
}
