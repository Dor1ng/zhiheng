import { human, authenticate, limit, invalid } from "./auth";
import type { Operation } from "./endpoints";
import type { Answers } from "../health";
import type { OrderStatus, ReportSnapshot } from "./contracts";
const shared = globalThis as typeof globalThis & { zhDb?: PrismaClient };
import { PrismaClient } from "@prisma/client";
import { cookies } from "next/headers";
import {
  checkWeeks,
  assess,
  change,
  questions,
  readQuiz,
  makePlan,
} from "../health";
const db = (shared.zhDb ??= new PrismaClient());
function fail(message: string, status = 400): never {
  throw Object.assign(Error(message), { status });
}
const allowed: Record<Operation, string[]> = {
  state: [],
  reports: [],
  report: [],
  subscription: [],
  deleteReport: [],
  logout: [],
  code: ["email", "token"],
  login: ["email", "code", "claim", "keep", "recover"],
  demo: ["claim", "token"],
  order: ["months"],
  orderStatus: [],
  pay: ["orderId"],
  start: ["token", "id", "version", "confirm", "reuse"],
  save: ["index", "version", "value", "weeks"],
  submit: ["version"],
};
const demo = process.env.ZHIHENG_DEMO === "1";
const emailLogin = !demo || process.env.DEMO_EMAIL_LOGIN === "1";
const local =
  process.env.NODE_ENV === "development" &&
  process.env.LOCAL_LOGIN === "true" &&
  !demo;
const cookie = demo ? "demo_sid" : "sid";
function publicSummary(raw: ReturnType<typeof assess>["summary"]) {
  const {
    w,
    t,
    bmi,
    goal,
    targetBMI,
    stage,
    category,
    basic,
    tip,
    focus,
    reason,
    check,
    period,
  } = raw;
  return {
    w,
    t,
    bmi,
    goal,
    targetBMI,
    stage,
    category,
    basic,
    tip,
    focus,
    reason,
    check,
    period: period?.weeks
      ? {
          weeks: period.weeks,
          requestedDate: period.requestedDate,
          start: period.start,
          observe: period.observe,
          short: period.short,
        }
      : undefined,
  };
}
export async function handle(req: Request, op: Operation, id?: string) {
  const jar = await cookies();
  try {
    if (req.headers.get("sec-fetch-site") === "cross-site")
      fail("不允许跨站请求", 403);
    const writes = req.method === "POST" || req.method === "PATCH";
    if (
      writes &&
      req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
        "application/json"
    )
      fail("需要 JSON 请求", 415);
    const input = writes
      ? await req.json().catch(() => fail("JSON 格式错误"))
      : {};
    if (
      !input ||
      typeof input !== "object" ||
      Array.isArray(input) ||
      Object.keys(input).some((k) => !allowed[op].includes(k))
    )
      fail("请求字段错误");
    const x = { ...input, op, id: id ?? input.id, reportId: id };
    for (const k of ["claim", "reuse", "confirm", "recover"])
      if (k in x && typeof x[k] !== "boolean") fail("需要布尔值");
    if ("keep" in x && !["guest", "account"].includes(x.keep))
      fail("草稿选择错误");
    if ("version" in x && (!Number.isSafeInteger(x.version) || x.version < 0))
      fail("版本号错误");
    if (["submit", "save"].includes(op) && !("version" in x))
      fail("缺少版本号");
    if (
      "weeks" in x &&
      (!Number.isInteger(x.weeks) || x.weeks < 0 || x.weeks > 104)
    )
      fail("周期错误");
    if (x.id !== undefined && typeof x.id !== "string") fail("编号错误");
    const ip =
      process.env.TRUST_PROXY === "1"
        ? req.headers.get("x-real-ip") || "unknown"
        : "direct";
    if (op === "demo" && !demo) fail("演示模式未开启", 403);
    if (["demo", "code", "start"].includes(op)) await human(op, x.token);
    if (op === "demo" || op === "start" || op === "order")
      await limit(db, op, ip, op === "demo" ? 10 : 30);
    if (op === "demo" || op === "start")
      await limit(db, "creation", "all", 1000);
    let proof;
    if (op === "code" || op === "login") {
      if (!emailLogin) fail("演示环境未启用邮箱登录", 403);
      proof = await authenticate(
        db,
        ip,
        local,
        x.email,
        op === "code",
        x.code,
        demo,
      );
      if (op === "code")
        return Response.json(
          { sent: true },
          { headers: { "Cache-Control": "no-store" } },
        );
    }
    const verified = proof;
    const result = await db.$transaction(
      async (tx) => {
        let s = await tx.session.findFirst({
          where: {
            id: jar.get(cookie)?.value || "-",
            expires: { gt: new Date() },
          },
        });
        let uid = s?.uid;
        if (x.op === "logout" && s) {
          await tx.session.delete({ where: { id: s.id } });
          uid = undefined;
        }
        if (!uid && (op === "state" || op === "logout"))
          return {
            sid: "",
            data: {
              demo,
              sitekey: process.env.TURNSTILE_SITE_KEY,
              simulation: local || demo,
              emailLogin,
              email: null,
              member: false,
              until: null,
              draft: null,
              history: [],
            },
          };
        if (!uid && !verified) {
          if (op !== "start" && op !== "demo") fail("请刷新页面", 401);
          uid = (await tx.user.create({ data: {} })).id;
        }
        if (x.op === "demo" && uid) {
          if (!demo) fail("演示模式未开启", 403);
          if (x.claim !== true) fail("请确认绑定演示资料");
          if ((await tx.user.findUniqueOrThrow({ where: { id: uid } })).email)
            fail("已登录", 409);
          await tx.user.update({
            where: { id: uid },
            data: { email: crypto.randomUUID() + "@demo.invalid" },
          });
          if (s) await tx.session.delete({ where: { id: s.id } });
          s = null;
        }
        if (verified) {
          const { email, digest } = verified;
          const consumed = await tx.challenge.deleteMany({
            where: {
              email,
              digest,
              attempts: { lt: 5 },
              expires: { gt: new Date() },
            },
          });
          if (!consumed.count) fail(invalid);
          if (x.recover && !(await tx.user.findUnique({ where: { email } })))
            fail("此邮箱尚未注册，请选择普通登录");
          const user = await tx.user.upsert({
            where: { email },
            create: { email },
            update: {},
          });
          if (
            uid &&
            x.claim &&
            !(await tx.user.findUniqueOrThrow({ where: { id: uid } })).email
          ) {
            const guest = await tx.assessment.findUnique({
              where: { draft: uid },
            });
            if (guest) {
              const existing = await tx.assessment.findUnique({
                where: { draft: user.id },
              });
              if (existing && !["account", "guest"].includes(x.keep))
                fail("两份草稿");
              if (existing && x.keep === "guest")
                await tx.assessment.delete({ where: { id: existing.id } });
              if (!existing || x.keep === "guest")
                await tx.assessment.update({
                  where: { id: guest.id },
                  data: { uid: user.id, draft: user.id },
                });
            }
            await tx.assessment.updateMany({
              where: { uid, draft: null },
              data: { uid: user.id },
            });
          }
          if (s) await tx.session.delete({ where: { id: s.id } });
          if (x.recover)
            await tx.session.deleteMany({ where: { uid: user.id } });
          s = null;
          uid = user.id;
        }
        if (!uid) fail("请登录", 401);
        if (!s || uid !== s.uid)
          s = await tx.session.create({
            data: { uid, expires: new Date(Date.now() + 604800000) },
          });
        const user = await tx.user.findUniqueOrThrow({
          where: { id: uid },
          include: { subscription: true },
        });
        let until = user.subscription?.until;
        let orderId;
        if (op === "orderStatus") {
          if (!user.email) fail("请登录", 401);
          if (!local && !demo) fail("暂未开放支付", 403);
          if (!id) fail("订单编号错误");
          const order = await tx.order.findFirst({ where: { id, uid } });
          if (!order) fail("订单不存在", 404);
          return {
            sid: s.id,
            data: {
              orderId: order.id,
              months: order.months,
              status: order.paid ? "PAID" : "PENDING",
              createdAt: order.createdAt?.toISOString() ?? null,
              paidAt: order.paidAt?.toISOString() ?? null,
            } satisfies OrderStatus,
          };
        }
        if (x.op === "order" || x.op === "pay") {
          if (!user.email) fail("请登录", 401);
          if (!local && !demo) fail("暂未开放支付", 403);
          if (x.op === "order") {
            if (![1, 3, 12].includes(x.months)) fail("套餐错误");
            orderId = (
              await tx.order.create({ data: { uid, months: x.months } })
            ).id;
          } else {
            if (!local && !demo) fail("模拟支付未开启", 403);
            if (typeof x.orderId !== "string" || !x.orderId)
              fail("订单编号错误");
            const o = await tx.order.findFirst({
              where: { uid, id: x.orderId },
            });
            if (!o) fail("订单不存在", 404);
            const updated = await tx.order.updateMany({
              where: { id: o.id, paid: false },
              data: { paid: true, paidAt: new Date() },
            });
            if (updated.count) {
              until = new Date(Math.max(Date.now(), until?.getTime() || 0));
              const day = until.getUTCDate();
              until.setUTCDate(1);
              until.setUTCMonth(until.getUTCMonth() + o.months + 1, 0);
              until.setUTCDate(Math.min(day, until.getUTCDate()));
              await tx.subscription.upsert({
                where: { uid },
                create: { uid, until },
                update: { until },
              });
            }
          }
        }
        if (x.op === "deleteReport") {
          if (typeof x.reportId !== "string" || !x.reportId)
            fail("缺少报告编号");
          const where = { id: x.reportId, uid, draft: null };
          if (!(await tx.assessment.findFirst({ where })))
            fail("报告不存在", 404);
          await tx.report.delete({ where: { id: x.reportId } });
          await tx.assessment.delete({ where: { id: x.reportId } });
        }
        const encode = (values: Answers, weeks = 0) => ({
          schema: 4,
          values,
          weeks,
        });
        const period = (raw: unknown) =>
          checkWeeks((raw as { weeks?: number })?.weeks ?? 0);
        let draft = await tx.assessment.findUnique({ where: { draft: uid } });

        if (x.op === "start") {
          if (x.confirm !== true) fail("请先确认适用范围");
          if (draft) {
            if (draft.id !== x.id || draft.version !== x.version)
              fail("草稿已更新", 409);
            await tx.assessment.delete({ where: { id: draft.id } });
          }
          let answers = Array(questions.length).fill(null);
          if (x.reuse) {
            const last = await tx.assessment.findFirst({
              where: { uid, draft: null },
              orderBy: { created: "desc" },
            });
            if (last) {
              answers = readQuiz(last.answers);
              answers[4] = null;
              answers[5] = null;
            }
          }
          draft = await tx.assessment.create({
            data: { uid, draft: uid, answers: encode(answers) },
          });
        }
        if (x.op === "save" || x.op === "submit") {
          if (!draft || draft.id !== x.id || draft.version !== x.version)
            fail("数据已更新，请刷新后核对", 409);
          const submit = x.op === "submit";
          const old = readQuiz(draft.answers);
          if (
            !submit &&
            old.findIndex((v) => v === null) >= 0 &&
            x.index > old.findIndex((v) => v === null)
          )
            fail("请按顺序作答");
          let weeks = period(draft.answers);
          if (!submit) {
            if (x.index === 0 && x.value !== old[0]) weeks = 0;
            if (x.index === 5 || (x.index === 4 && old[0] === 2)) {
              try {
                weeks = checkWeeks(x.weeks === undefined ? weeks : x.weeks);
              } catch {
                fail("周期应为 1～104 的整数周或自动安排");
              }
            }
          }
          let answers, report;
          try {
            answers = submit ? old : change(old, x.index, x.value);
            if (submit) report = assess(answers, Date.now(), weeks);
          } catch (e) {
            fail((e as Error).message);
          }
          draft = await tx.assessment.update({
            where: { id: draft.id, version: x.version },
            data: {
              answers: encode(answers, weeks),
              version: { increment: 1 },
              ...(submit
                ? { draft: null, report: { create: { result: report! } } }
                : {}),
            },
          });
          if (submit) draft = null;
        }
        const member = !!until && until > new Date();
        if (op === "subscription")
          return { sid: s.id, data: { member, until: until ?? null } };
        const history = (
          await tx.assessment.findMany({
            where: { uid, draft: null, ...(op === "report" ? { id } : {}) },
            include: { report: true },
            orderBy: { created: "desc" },
          })
        ).map((r) => {
          const data = r.report!.result as unknown as ReportSnapshot;
          const answers = readQuiz(r.answers);
          return {
            profile: { age: answers[1], sex: answers[2], height: answers[3] },
            id: r.id,
            date: r.created,
            summary: member ? data.summary : publicSummary(data.summary),
            locked: !member && !data.summary.basic,
            ...(!member && !data.summary.basic
              ? { message: "开通会员查看完整报告" }
              : {}),
            ...(member
              ? {
                  full: data.full
                    ? {
                        ...data.full,
                        plan: data.full.plan ?? makePlan(answers),
                        habits: answers.slice(6),
                      }
                    : null,
                }
              : {}),
          };
        });
        if (op === "report") {
          if (!history.length) fail("报告不存在", 404);
          return { sid: s.id, data: history[0] };
        }
        if (op === "reports") return { sid: s.id, data: { history } };
        return {
          sid: s.id,
          data: {
            demo,
            sitekey: process.env.TURNSTILE_SITE_KEY,
            simulation: local || demo,
            emailLogin,
            email: user.email,
            temporary: demo && !!user.email?.endsWith("@demo.invalid"),
            member,
            until,
            draft: draft
              ? {
                  id: draft.id,
                  version: draft.version,
                  weeks: period(draft.answers),
                  answers: readQuiz(draft.answers),
                }
              : null,
            history,
            orderId,
          },
        };
      },
      { isolationLevel: "Serializable" },
    );
    if (op === "logout") jar.delete(cookie);
    else if (result.sid && result.sid !== jar.get(cookie)?.value)
      jar.set(cookie, result.sid, {
        httpOnly: true,
        sameSite: "lax",
        secure:
          process.env.NODE_ENV === "production" &&
          !(demo && process.env.DEMO_LOOPBACK === "1"),
        path: "/",
        maxAge: 604800,
      });
    return Response.json(result.data, {
      headers: { "Cache-Control": "private, no-store" },
    });
  } catch (e: any) {
    return Response.json(
      { error: e.status ? e.message : "操作失败，请刷新或稍后再试" },
      {
        status:
          e.status ||
          (["P2034", "P2025", "P2002"].includes(e.code) ? 409 : 500),
      },
    );
  }
}
