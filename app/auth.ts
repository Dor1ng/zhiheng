import { createHmac, createHash, randomInt } from "node:crypto";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import nodemailer from "nodemailer";
import type { PrismaClient } from "@prisma/client";

function reject(message: string, status = 400): never {
  throw Object.assign(Error(message), { status });
}
export async function limit(
  db: PrismaClient,
  scope: string,
  value: string,
  max: number,
  seconds = 3600,
) {
  const key = scope + ":" + createHash("sha256").update(value).digest("hex");
  const now = new Date(),
    expires = new Date(+now + seconds * 1000);
  const changed = await db.$executeRaw`
 INSERT INTO "Quota" ("key","used","expires") VALUES (${key},1,${expires})
 ON CONFLICT ("key") DO UPDATE SET
 "used"=CASE WHEN "Quota"."expires"<=${now} THEN 1 ELSE "Quota"."used"+1 END,
 "expires"=CASE WHEN "Quota"."expires"<=${now} THEN ${expires} ELSE "Quota"."expires" END
 WHERE "Quota"."expires"<=${now} OR "Quota"."used"<${max}`;
  if (!changed)
    reject(
      scope === "cooldown"
        ? "请等待 60 秒后再发送"
        : "操作次数已达上限，请稍后再试",
      429,
    );
}
export const invalid = "验证码错误、已过期或尝试次数过多，请重新获取";
export async function authenticate(
  db: PrismaClient,
  ip: string,
  local: boolean,
  raw: unknown,
  send: boolean,
  input: unknown,
  demo = false,
) {
  if (
    typeof raw !== "string" ||
    raw.length > 254 ||
    !/^([a-z0-9._%+-]{1,64})@([a-z0-9-]+\.)+[a-z]{2,63}$/i.test(raw) ||
    raw.toLowerCase().endsWith(".invalid")
  )
    reject("请填写有效邮箱");
  const email = raw.toLowerCase();
  const {
    OTP_SECRET,
    SMTP_HOST,
    SMTP_USER,
    SMTP_PASS,
    SMTP_FROM,
    SMTP_PORT,
    OTP_OUTBOX,
  } = process.env;
  const secret = local ? "development-only" : OTP_SECRET;
  if (
    !secret ||
    (!local &&
      (secret.length < 32 ||
        !SMTP_HOST ||
        !SMTP_USER ||
        !SMTP_PASS ||
        !SMTP_FROM ||
        !["465", "587"].includes(SMTP_PORT || "465")))
  )
    reject("邮箱服务尚未配置，请联系管理员", 503);
  await limit(db, send ? "mail" : "verify", ip, send ? 20 : 60);
  if (!send && (typeof input !== "string" || !/^\d{6}$/.test(input)))
    reject(invalid);
  const code = send ? String(randomInt(100000, 1000000)) : String(input);
  const digest = createHmac("sha256", secret)
    .update((demo ? "demo:" : "account:") + email + "\0" + code)
    .digest("hex");
  if (!send) {
    // Wrong guesses commit separately, even when the login transaction fails.
    await db.challenge.updateMany({
      where: {
        email,
        digest: { not: digest },
        attempts: { lt: 5 },
        expires: { gt: new Date() },
      },
      data: { attempts: { increment: 1 } },
    });
    return { email, digest };
  }
  await limit(db, "cooldown", email, 1, 60);
  await limit(db, "recipient", email, 5);
  await limit(db, "mail-total", "all", 300);
  const data = { digest, expires: new Date(Date.now() + 300000), attempts: 0 };
  await db.challenge.upsert({
    where: { email },
    create: { email, ...data },
    update: data,
  });
  try {
    if (local) {
      const dir = OTP_OUTBOX || ".env.outbox";
      await mkdir(dir, { recursive: true, mode: 0o700 });
      await writeFile(join(dir, email + ".txt"), code, { mode: 0o600 });
    } else {
      const port = Number(SMTP_PORT || 465);
      const transport = nodemailer.createTransport({
        host: SMTP_HOST,
        port,
        secure: port === 465,
        requireTLS: true,
        auth: { user: SMTP_USER!, pass: SMTP_PASS! },
        connectionTimeout: 8000,
        greetingTimeout: 8000,
        socketTimeout: 15000,
      });
      await transport.sendMail({
        from: SMTP_FROM,
        to: email,
        subject: demo ? "【知衡演示环境】登录验证码" : "知衡登录验证码",
        text:
          (demo ? "此验证码仅适用于知衡评审演示站，账户与正式站独立。" : "") +
          "验证码为 " +
          code +
          "，5 分钟内有效。可用于登录或找回账户，请勿转发。如非本人操作，请忽略。",
      });
    }
  } catch {
    await db.challenge.deleteMany({ where: { email, digest } });
    reject("邮件发送失败，请稍后重试", 502);
  }
  return { email, digest };
}
export async function human(action: string, token: unknown) {
  const {
    TURNSTILE_SECRET: secret,
    TURNSTILE_SITE_KEY: key,
    TURNSTILE_HOSTNAME: host,
  } = process.env;
  if (!secret && !key && !host) return;
  if (!secret || !key || !host) reject("人机验证配置不完整", 503);
  if (typeof token !== "string" || !token || token.length > 2048)
    reject("请完成人机验证", 403);
  const result = await fetch(
    "https://challenges.cloudflare.com/turnstile/v0/siteverify",
    {
      method: "POST",
      body: new URLSearchParams({ secret, response: token }),
      signal: AbortSignal.timeout(8000),
    },
  )
    .then((r) => (r.ok ? r.json() : null))
    .catch(() => null);
  if (!result) reject("人机验证服务暂不可用", 503);
  if (
    result.success !== true ||
    result.action !== action ||
    result.hostname !== host
  )
    reject("人机验证失败，请重试", 403);
}
