// Preloaded only in the isolated Next test process. Excluded from deployment.
import nodemailer from "nodemailer";
import { mkdirSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import assert from "node:assert/strict";
assert.equal(process.env.SMTP_HOST, "mock.invalid");
nodemailer.createTransport = (options) => ({
  sendMail: async (mail) => {
    assert.equal(options.host, "mock.invalid");
    if (process.env.ZHIHENG_DEMO === "0") {
      assert.equal(mail.subject, "知衡登录验证码");
      assert.doesNotMatch(mail.text, /演示/);
    } else {
      assert.match(mail.subject, /演示环境/);
      assert.match(mail.text, /正式站独立/);
    }
    assert.match(mail.to, /^[a-f0-9-]+@example\.com$/);
    const dir = resolve(".test-site/demo-outbox");
    mkdirSync(dir, { recursive: true });
    writeFileSync(resolve(dir, mail.to + ".txt"), mail.text.match(/\d{6}/)[0]);
  },
});
