import test from "node:test";
import assert from "node:assert/strict";
import { valid, assess, change, readQuiz } from "./health.ts";
const a = [0, 25, 0, 175, 80, 72, 0, 0, 2, 2, 3, 3, 3, 3, 3, 3];
test("预测及基础代谢", () => {
  let r = assess(a);
  assert.equal(r.full.days, 112);
  assert.equal(r.full.bmr, 1897);
  assert.equal(r.summary.category, "超重");
});
test("目标切换", () => {
  assert.equal(change(a, 0, 2)[5], 80);
  assert.throws(() => change(a, 5, 45));
  assert.equal(assess(change(a, 4, 75)).full.days, 42);
});
test("正常体重", () =>
  assert.equal(assess(change(change(a, 5, 65), 4, 70)).full.days, 0));
test("输入校验", () => {
  for (let i of [1, 3, 4, 5])
    for (let v of [null, undefined, NaN, Infinity, "80", -1, 0, 9999])
      assert.ok(!valid(i, v));
  for (let v of [18, 65]) assert.ok(valid(1, v));
  assert.throws(() => assess([]));
});
test("维持模式自动填充，报告无预测", () => {
  const r = assess(change(a, 0, 2));
  assert.equal(r.summary.t, 80);
  assert.equal(r.full.days, 0);
  assert.deepEqual(r.full.curve, []);
});
test("增重曲线和日期", () => {
  const r = assess(
    [1, 25, 0, 175, 55, 60, ...a.slice(6)],
    Date.UTC(2026, 0, 1),
  );
  assert.equal(r.full.days, 140);
  assert.equal(r.full.curve.at(-1).weight, 60);
  assert.equal(r.full.date, "2026-05-21");
});
test("阶段目标、极端数据和缺失答案", () => {
  assert.ok(assess(change(a, 5, 76)).summary.stage);
  assert.equal(assess(change(a, 4, 180)).full, null);
  assert.throws(() => assess(a.slice(0, -1)));
});
test("BMI 分界点", () => {
  for (const [w, category] of [
    [74, "正常"],
    [96, "超重"],
    [112, "肥胖"],
  ])
    assert.equal(
      assess([2, 25, 0, 200, w, w, ...a.slice(6)]).summary.category,
      category,
    );
});
test("50 kg 减至 45 kg 按身高校验", () => {
  const data = [0, 25, 1, 160, 50, null];
  assert.throws(() => change(data, 5, 45), /低于 18.5.*47.4～49.9/);
  assert.equal(change(data, 5, 47.4)[5], 47.4);
  assert.throws(() => change(data, 5, 50), /低于当前体重/);
  data[3] = 155;
  assert.equal(change(data, 5, 45)[5], 45);
  data[3] = 170;
  assert.throws(() => change(data, 5, 45), /改选维持/);
});
test("新版按漏餐、甜饮、活动和实际场景分流", () => {
  const input = [...a];
  input[15] = 2;
  assert.match(assess(input).summary.tip, /套餐/);
  input[8] = 0;
  input[12] = 2;
  assert.equal(assess(input).full.plan.first.key, "drink");
  input[12] = 0;
  input[13] = 1;
  assert.equal(assess(input).full.plan.first.key, "move");
  input[13] = 3;
  input[9] = 0;
  assert.equal(assess(input).full.plan.first.key, "veg");
  input[9] = 2;
  input[14] = 2;
  assert.equal(assess(input).full.plan.first.key, "sit");
  input[14] = 0;
  assert.equal(assess(input).full.plan.first.key, "steady");
  assert.equal(
    assess([1, 25, 0, 175, 55, 60, ...input.slice(6)]).full.plan.first.key,
    "gain",
  );
});
test("旧版答案不套用新含义，不确定项不判为达标", () => {
  const old = readQuiz(a);
  for (const i of [8, 9, 12, 13]) assert.equal(old[i], null);
  assert.deepEqual(readQuiz({ schema: 3, values: a }), a);
  const unknown = assess([...a.slice(0, 8), 3, 3, 3, 3, 3, 4, 3, 3]);
  assert.ok(unknown.full.plan.dimensions.every((x) => x.status === "暂不判断"));
});
test("期望日期独立于参考日期，短期限不加大热量差", () => {
  const now = Date.UTC(2026, 11, 31, 16);
  const auto = assess(a, now),
    fast = assess(a, now, 8),
    slow = assess(a, now, 24);
  assert.equal(fast.summary.period.start, "2027-01-01");
  assert.equal(fast.summary.period.requestedDate, "2027-02-26");
  assert.equal(fast.full.days, 112);
  assert.equal(fast.full.intake, auto.full.intake);
  assert.equal(fast.full.timing.short, true);
  assert.equal(slow.full.days, 168);
  assert.equal(slow.full.date, "2027-06-18");
  assert.ok(slow.full.intake > fast.full.intake);
  assert.equal(slow.full.curve[6].weight, 78.4);
  assert.equal(slow.full.curve.at(-1).weight, 72);
  for (const n of [-1, 105, 1.2, "4", null])
    assert.throws(() => assess(a, now, n));
});
test("增重延长周期与维持回顾", () => {
  const now = Date.UTC(2026, 0, 1);
  const gain = assess([1, 25, 0, 175, 55, 60, ...a.slice(6)], now, 40);
  assert.equal(gain.full.days, 280);
  assert.equal(gain.full.intake - gain.full.tdee, 150);
  const stable = assess(change(a, 0, 2), now, 12);
  assert.equal(stable.summary.period.observe, true);
  assert.equal(stable.summary.period.requestedDate, "2026-03-26");
  assert.equal(stable.full.days, 0);
  assert.deepEqual(stable.full.curve, []);
});
