import { readFileSync } from "node:fs";
import { chromium, firefox, webkit } from "playwright";
import assert from "node:assert/strict";
const engine = process.env.TEST_BROWSER || "chromium";
const browser = await { chromium, firefox, webkit }[engine].launch(
  engine === "chromium" && process.platform === "win32"
    ? { channel: "chrome" }
    : {},
);
try {
  for (const goal of [0, 1, 2]) {
    const maintain = goal === 2,
      gain = goal === 1;
    const p = await browser.newPage({
      viewport: { width: maintain ? 1366 : gain ? 768 : 390, height: 844 },
    });
    p.setDefaultTimeout(10000);
    const click = (name) =>
      p.getByRole("button", { name, exact: true }).click();
    p.on("dialog", (d) => d.accept());
    const errors = [];
    p.on("pageerror", (e) => errors.push(e.message));
    await p.goto(process.env.TEST_URL || "http://127.0.0.1:3017", {
      timeout: 90000,
    });
    await p.locator(".goals button").nth(goal).click();
    await p.getByRole("checkbox").check();
    await click("继续 →");
    for (let i = 1; i < 16; i++) {
      if (maintain && i === 5) continue;
      if (i === 6 || i === 10) await click("继续填写");

      const title = (await import("./health.ts")).questions[i][0];
      await p.getByRole("heading", { name: title, exact: true }).waitFor();
      if (i === 3) {
        await p.reload();
        await p.getByRole("heading", { name: title, exact: true }).waitFor();
      }
      const value = { 1: 25, 3: 175, 4: gain ? 55 : 80, 5: gain ? 60 : 72 }[i];
      if (value) {
        assert.equal(
          await p.locator(".quantity b").innerText(),
          i === 1 ? "周岁" : i === 3 ? "cm" : "kg",
        );
        if (i === 1) {
          await p.locator(".quantity input").fill("17");
          assert.match(await p.locator("#range").innerText(), /18～65/);
          assert.ok(
            await p.getByRole("button", { name: "继续 →" }).isDisabled(),
          );
        }
      }
      if (value) await p.locator(".quantity input").fill(String(value));
      else await p.locator("fieldset div button").first().click();
      if (i === (maintain ? 4 : 5)) {
        await p.getByLabel("自定周期").fill("105");
        assert.ok(await p.getByRole("button", { name: "继续 →" }).isDisabled());
        await click("8 周");
        if (!maintain) await p.getByText(/将这天作为阶段检查点/).waitFor();
      }
      await click("继续 →");
    }
    await p.locator(".groups").waitFor();
    assert.equal(await p.locator(".groups section").count(), 3);
    assert.equal(await p.locator(".groups button").count(), maintain ? 15 : 16);
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    );
    await click("修改年龄");
    await p.locator(".quantity input").fill("26");
    await click("继续 →");
    await p.getByText("26 周岁").waitFor();
    await p.getByText(/8 周 ·/).waitFor();
    await click("生成报告");
    await p.locator(".reportPeriod").filter({ hasText: "8 周" }).waitFor();
    await p.getByText("解锁完整报告").waitFor();
    assert.equal(await p.locator(".insights").count(), 0);
    await click("登录");
    const dual = process.env.PROD_DEMO === "1",
      quick = dual && !gain;
    await p.getByPlaceholder("name@example.com").waitFor();
    assert.equal(
      await p.getByRole("button", { name: "一键体验演示" }).count(),
      dual ? 1 : 0,
    );
    if (quick) await click("一键体验演示");
    else {
      const email = crypto.randomUUID() + "@example.com";
      await p.getByPlaceholder("name@example.com").fill(email);
      await click("获取验证码");
      await p.getByPlaceholder("输入验证码").waitFor();
      await p
        .getByPlaceholder("输入验证码")
        .fill(
          readFileSync(process.env.OTP_OUTBOX + "/" + email + ".txt", "utf8"),
        );
      await p.getByRole("checkbox").check();
      await click("验证并登录");
    }
    await p.getByText("退出登录").waitFor();
    if (dual) {
      const jar = await p.context().cookies();
      assert.ok(jar.some((c) => c.name === "demo_sid" && c.httpOnly));
      assert.ok(!jar.some((c) => c.name === "sid"));
      const state = await p.request
        .get(process.env.TEST_URL + "/api/session")
        .then((r) => r.json());
      assert.equal(state.temporary, quick);
      assert.equal(state.history.length, 1);
    }
    const created = [],
      callbacks = [];
    let committedUntil;
    if (!maintain) {
      p.on("request", (req) => {
        if (req.method() !== "POST") return;
        const path = new URL(req.url()).pathname;
        if (path === "/api/orders") created.push(path);
        if (path === "/pay") callbacks.push(req.postDataJSON().orderId);
      });
      await p.route(
        "**/pay",
        async (route) => {
          if (!gain) {
            const result = await route.fetch();
            assert.equal(result.status(), 200);
            committedUntil = (await result.json()).until;
            assert.ok(committedUntil);
          }
          await route.abort("failed");
        },
        { times: 1 },
      );
    }
    await click("1 个月 · ¥29.9");
    if (!maintain) {
      await p.getByText("支付结果未确认，请核对原订单。").waitFor();
      await p.reload();
      await click("核对原订单");
      await p.getByRole("button", { name: "1 个月 · ¥29.9" }).waitFor();
      assert.equal(created.length, 1);
      assert.equal(callbacks.length, gain ? 2 : 1);
      assert.equal(new Set(callbacks).size, 1);
      const status = await p.request
        .get(new URL("/api/orders/" + callbacks[0], p.url()).href)
        .then((r) => r.json());
      assert.equal(status.status, "PAID");
      if (!gain) {
        const state = await p.request
          .get(new URL("/api/session", p.url()).href)
          .then((r) => r.json());
        assert.equal(state.until, committedUntil);
      }
      console.log(
        "PASS original order recovered after",
        gain ? "lost request" : "lost response",
      );
    }
    await p
      .getByText(
        maintain ? /每日消耗构成/ : gain ? /预计 140 天/ : /预计 112 天/,
      )
      .waitFor();
    await p.reload();
    await p
      .getByText(
        maintain ? /每日消耗构成/ : gain ? /预计 140 天/ : /预计 112 天/,
      )
      .waitFor();
    assert.equal(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      true,
    );
    console.log(
      "PASS",
      maintain ? "desktop maintain" : gain ? "tablet gain" : "mobile reduction",
      quick
        ? "quick demo + pay + refresh"
        : dual
          ? "demo SMTP mock + pay + refresh"
          : "OTP + pay + refresh",
    );
    assert.equal(await p.locator(".week li").count(), 7);
    assert.equal(await p.locator(".signals>div").count(), 5);
    await p.locator(".decision button").nth(1).click();
    assert.equal(await p.locator(".decision [aria-pressed=true]").count(), 1);
    await click("会员中心");
    await click("查看报告");
    await click("管理历史报告");
    await click("删除");
    await p.getByText("还没有历史报告。").waitFor();
    await click("开始测评");
    await p.locator(".goals").waitFor();
    assert.deepEqual(errors, []);
    await p.close();
  }
} finally {
  await browser.close();
}
