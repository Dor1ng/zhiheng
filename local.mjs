import EmbeddedPostgres from "embedded-postgres";
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import { resolve } from "node:path";
const test = process.argv.includes("--test");
const demo = process.argv.includes("--demo");
const port = demo ? 55436 : test ? 55437 : 55438;
const databaseDir = resolve(
  demo ? ".pg-demo" : test ? ".pg-integration" : ".pg-local",
);
const pg = new EmbeddedPostgres({
  databaseDir,
  user: "postgres",
  password: "localdev",
  port,
  persistent: true,
  initdbFlags: ["--encoding=UTF8", "--locale=C"],
});
const env = {
  ...process.env,
  LOCAL_LOGIN: demo ? "false" : "true",
  ZHIHENG_DEMO: demo ? "1" : "0",
  DEMO_LOOPBACK: demo ? "1" : "0",
  ...(test ? { BROWSER_TEST: "1" } : {}),
  DATABASE_URL:
    "postgresql://postgres:localdev@127.0.0.1:" + port + "/postgres",
};
function run(...args) {
  return new Promise((ok, no) => {
    const p = spawn(process.execPath, args, { env, stdio: "inherit" });
    p.on("exit", (code) => (code ? no(Error(String(code))) : ok()));
    p.on("error", no);
  });
}
if (!existsSync(resolve(databaseDir, "PG_VERSION"))) await pg.initialise();
await pg.start();
try {
  await run("node_modules/prisma/build/index.js", "migrate", "deploy");
  if (test) {
    await run("flow.mjs");
    if (process.argv.includes("--production")) {
      await run("verify-demo.mjs", "--formal");
      await run("verify-demo.mjs");
    }
  } else if (demo)
    await run(
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3018",
    );
  else
    await run(
      "node_modules/next/dist/bin/next",
      "dev",
      "--webpack",
      "-H",
      "127.0.0.1",
      "-p",
      "3017",
    );
} finally {
  if (process.platform === "win32")
    spawnSync(
      resolve(
        "node_modules/@embedded-postgres/windows-x64/native/bin/pg_ctl.exe",
      ),
      ["stop", "-D", databaseDir, "-m", "fast"],
    );
  else await pg.stop();
}
