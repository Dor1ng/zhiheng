"use client";
import { checkHuman } from "./human";
import { requestFor, type Operation } from "./endpoints";
import type {
  ApiError,
  OrderStatus,
  PaymentResponse,
  SessionState,
} from "./contracts";
import { useState, useEffect, useRef } from "react";
import { Account, Insights } from "./panels";
import {
  schedule,
  prompts,
  questions as q,
  fields,
  hint,
  valid,
  targetRange,
} from "../health";
const pendingKey = "zhiheng.pendingOrder";
export default function Home() {
  const [modal, show] = useState(""),
    [email, mail] = useState(""),
    [recover, setRecover] = useState(false),
    [code, otp] = useState(""),
    [entry, enter] = useState(""),
    [claim, bind] = useState(false);
  const [pending, remember] = useState<string | null>(null);
  const paying = useRef(false);
  const [s, set] = useState<
      Partial<SessionState> & Pick<SessionState, "history">
    >({ history: [] }),
    [i, step] = useState(0),
    [v, pick] = useState<number | null>(null),
    [ok, agree] = useState(false),
    [error, warn] = useState(""),
    [busy, wait] = useState(false),
    [index, select] = useState(0);
  const [account, setAccount] = useState(false),
    [view, setView] = useState(false);
  const d = view ? null : s.draft,
    a = d?.answers || [],
    r = s.history[index],
    h = r?.summary,
    f = r?.full;
  const [weeks, setWeeks] = useState("0");
  const planning = i === 5 || (i === 4 && a[0] === 2);
  const badWeeks =
    planning &&
    weeks !== "0" &&
    (!/^\d+$/.test(weeks) || +weeks < 1 || +weeks > 104);
  const field = fields[i],
    target = i === 5 ? targetRange(a, v) : undefined,
    invalid = !!target?.reason || (!!field && v != null && !valid(i, v));
  const preview =
    planning && !invalid && v != null && !badWeeks
      ? schedule(
          [...a.slice(0, 4), i === 4 ? v : a[4], v],
          Number(weeks),
          Date.now(),
        )
      : null;
  const reviewPeriod =
    i === q.length && d ? schedule(a, d.weeks || 0, Date.now()) : null;
  const labels = [
    "体重目标",
    "年龄",
    "性别",
    "身高",
    "当前体重",
    "目标体重",
    "日常活动",
    "每周运动",
    "因忙漏餐",
    "午晚餐都有菜",
    "主要困难",
    "可用时间",
    "含糖饮料",
    "有氧折合",
    "连续坐姿",
    "正餐来源",
  ];
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [i, modal, r?.id, account, view]);
  function go(n: number, answers = a, savedWeeks = d?.weeks || 0) {
    setWeeks(String(savedWeeks));
    step(n);
    pick(answers[n] ?? null);
    warn("");
  }
  async function send(
    op: Operation,
    x: Record<string, unknown> = {},
  ): Promise<PaymentResponse | undefined> {
    wait(true);
    warn("");
    try {
      if (s.sitekey && ["demo", "start", "code"].includes(op))
        x = { ...x, token: await checkHuman(s.sitekey, op) };
      const { path, options } = requestFor(op, {
        ...(["start", "submit", "save"].includes(op)
          ? { id: d?.id, version: d?.version }
          : {}),
        ...x,
      });
      const res = await fetch(path, options);
      const response: PaymentResponse | ApiError | { sent: boolean } =
        await res.json();
      if (res.status === 409 && op === "save") {
        const saved = await fetch("/api/session").then((r) => r.json());
        if (saved.draft?.id === x.id) {
          set(saved);
          const val = saved.draft.answers[i];
          warn(
            "另一处已修改。当前保存值为 " +
              (q[i][val + 1] ?? val ?? "未填") +
              "，核对后点击继续可提交本页答案。",
          );
          return;
        }
      }
      if ("error" in response) throw Error(response.error);
      if (!res.ok) throw Error("请求失败");
      if ("sent" in response) {
        otp("sent");
        enter("");
        return;
      }
      const data = response;
      if (op === "login" || op === "demo" || op === "logout") {
        clearOrder();
        show("");
        otp("");
        setRecover(false);
        enter("");
        mail("");
        bind(false);
      }
      if (op === "start" || op === "submit" || op === "logout") agree(false);
      if (op === "save" && (x.index === 5 || (x.index === 4 && a[0] === 2)))
        show("target");
      if (op === "save" && x.index === 9) show("feedback");
      set(data);
      if (op === "deleteReport") {
        select(0);
        setView(false);
        return data;
      }
      if (op !== "order" && op !== "pay") {
        select(0);
        setView(false);
        setAccount(false);
      } else return data;
      const ans = data.draft?.answers || [];
      const missing = ans.indexOf(null);
      go(
        !data.draft ? 0 : missing < 0 ? q.length : missing,
        ans,
        data.draft?.weeks || 0,
      );
      return data;
    } catch (e) {
      const message = e instanceof Error ? e.message : "请求失败，请重试";
      if (message === "两份草稿") show("choose");
      warn(message);
    } finally {
      wait(false);
    }
  }
  const boot = useRef(false);
  useEffect(() => {
    if (boot.current) return;
    boot.current = true;
    send("state").then((state) => {
      if (state?.email && state.simulation) {
        try {
          remember(sessionStorage.getItem(pendingKey));
        } catch {
          /* Storage disabled. */
        }
      }
    });
  }, []);
  async function start() {
    if (v == null) return;
    let draft = d;
    if (!draft) draft = (await send("start", { confirm: ok }))?.draft;
    if (draft)
      await send("save", {
        index: i,
        ...(planning ? { weeks: Number(weeks) } : {}),
        value: v,
        id: draft.id,
        version: draft.version,
      });
  }
  function clearOrder() {
    remember(null);
    try {
      sessionStorage.removeItem(pendingKey);
    } catch {
      /* Storage disabled. */
    }
  }
  async function pay(months?: number) {
    if (paying.current) return;
    if (!s.email) {
      show("login");
      return;
    }
    paying.current = true;
    wait(true);
    try {
      let orderId = pending;
      if (orderId) {
        const { path, options } = requestFor("orderStatus", { id: orderId });
        const res = await fetch(path, options);
        const order: OrderStatus | ApiError = await res.json();
        if (res.status === 404) clearOrder();
        if ("error" in order) throw Error(order.error);
        if (!res.ok || order.orderId !== orderId) throw Error("订单核对失败");
        if (order.status === "PAID") {
          if (await send("state")) {
            clearOrder();
            warn("原订单已支付，会员状态已同步。");
          }
          return;
        }
        if (
          order.status !== "PENDING" ||
          !confirm("继续原订单的 " + order.months + " 个月模拟支付？")
        )
          return;
      } else {
        if (
          !months ||
          !confirm("确认模拟开通 " + months + " 个月？不会真实扣款。")
        )
          return;
        const o = await send("order", { months });
        if (!o?.orderId) return;
        orderId = o.orderId;
        // Never start the callback unless its ID survives a reload.
        sessionStorage.setItem(pendingKey, orderId);
        remember(orderId);
      }
      if (await send("pay", { orderId })) clearOrder();
      else warn("支付结果未确认，请核对原订单。");
    } catch (e) {
      warn(
        pending
          ? "无法核对原订单，请稍后重试。"
          : "无法保存订单号，未发起支付。请允许浏览器存储。",
      );
    } finally {
      paying.current = false;
      wait(false);
    }
  }
  return (
    <main>
      {s.demo && <small>演示环境 · 请使用虚构资料 · 模拟支付不扣款</small>}
      <header>
        <strong>
          <i aria-hidden />
          知衡
        </strong>
        <nav>
          {!modal && (
            <button
              disabled={busy}
              className="userLink"
              onClick={() => {
                warn("");
                setAccount(!account);
              }}
            >
              {account ? "返回" : s.member ? "会员中心" : "个人中心"}
            </button>
          )}
          {s.email ? (
            <button
              onClick={() =>
                confirm(
                  s.temporary
                    ? "退出后不能找回此演示账户，确定退出？"
                    : "确定退出登录？",
                ) && send("logout")
              }
            >
              退出登录
            </button>
          ) : (
            <button onClick={() => show("login")}>登录</button>
          )}
        </nav>
      </header>
      <div className="land">
        <div>
          {modal === "login" || modal === "choose"
            ? "我的账户"
            : account
              ? "个人中心"
              : !d && r
                ? "我的体重报告"
                : i === q.length
                  ? "测评回顾"
                  : !i
                    ? "免费体重测评"
                    : i < 6
                      ? "身体与目标"
                      : i < 10 || i >= 12
                        ? "生活习惯"
                        : "行动偏好"}
        </div>
        {!i && !modal && !r && !account && (
          <p>用 3 分钟，了解体重与日常习惯的关系</p>
        )}
        <svg aria-hidden viewBox="0 0 1440 180" preserveAspectRatio="none">
          <path
            fill="#76c5bf"
            d="M0 50L160 90 245 38 420 138 570 117 780 159 1040 100 1140 65 1200 95 1370 12 1440 60V180H0Z"
          />
          <path
            fill="#399b99"
            d="M0 130L245 38 205 145 495 180H0ZM965 180L1140 65 1110 160 1370 12 1310 164 1440 84V180Z"
          />
          <path
            fill="#247d83"
            d="M0 75L255 157 440 132 625 180H0ZM895 180L1160 135 1210 148 1440 65V180Z"
          />
          <path
            fill="white"
            d="M0 148L290 173 425 157 829 176 1120 150 1310 164 1440 131V180H0Z"
          />
        </svg>
      </div>
      <fieldset
        className={
          modal || account
            ? "dialog"
            : !d && r
              ? "report"
              : i === q.length
                ? "review"
                : i
                  ? "question"
                  : "home"
        }
        disabled={busy || (!s.email && s.email === undefined && !error)}
      >
        {modal ? (
          <section className="box">
            {modal === "login" || modal === "choose" ? (
              <>
                <h2>登录知衡</h2>
                {s.emailLogin && (
                  <>
                    <p>
                      {s.demo
                        ? "演示账户与正式站独立。首次验证自动注册，再次登录可恢复演示报告。"
                        : "首次验证自动注册。已有账户请使用原邮箱登录，恢复历史报告与会员。"}
                    </p>
                    <input
                      type="email"
                      placeholder="name@example.com"
                      value={email}
                      onChange={(e) => {
                        mail(e.target.value);
                        otp("");
                      }}
                    />
                    <button onClick={() => send("code", { email })}>
                      获取验证码
                    </button>
                    {code && (
                      <>
                        <p>验证码已发送，5 分钟内有效，最多尝试 5 次。</p>
                        <input
                          autoComplete="one-time-code"
                          inputMode="numeric"
                          maxLength={6}
                          placeholder="输入验证码"
                          value={entry}
                          onChange={(e) => enter(e.target.value)}
                        />
                        <p>
                          <label>
                            <input
                              type="checkbox"
                              checked={claim}
                              onChange={(e) => bind(e.target.checked)}
                            />{" "}
                            将本次游客记录绑定至账户
                          </label>
                        </p>
                        <button
                          type="button"
                          aria-pressed={recover}
                          onClick={() => setRecover(!recover)}
                        >
                          {recover ? "返回普通登录" : "找回账户并退出其他设备"}
                        </button>
                        {recover && <p>验证原邮箱后，其他设备将全部退出。</p>}
                        {modal === "choose" ? (
                          ["guest", "account"].map((k) => (
                            <button
                              key={k}
                              onClick={() =>
                                send("login", {
                                  email,
                                  code: entry,
                                  claim,
                                  keep: k,
                                  recover,
                                })
                              }
                            >
                              保留{k === "guest" ? "游客" : "账户"}草稿
                            </button>
                          ))
                        ) : (
                          <button
                            className="cta"
                            onClick={() =>
                              send("login", {
                                email,
                                code: entry,
                                claim,
                                recover,
                              })
                            }
                          >
                            {recover ? "验证并找回账户" : "验证并登录"}
                          </button>
                        )}
                      </>
                    )}
                  </>
                )}
                {s.demo && modal === "login" && (
                  <>
                    {s.emailLogin && <div className="demoDivider">或</div>}
                    <button
                      className={s.emailLogin ? "demoQuick" : "cta"}
                      onClick={() => send("demo", { claim: true })}
                    >
                      一键体验演示
                    </button>
                    <p>
                      点击即同意将本次游客记录绑定至临时账户。无需邮箱，退出后无法找回。
                    </p>
                  </>
                )}
              </>
            ) : (
              <>
                <h2>
                  {modal === "target" ? "你的目标已记录" : "还差最后六题"}
                </h2>
                <p>
                  {modal === "target"
                    ? a[4] + " kg → " + a[5] + " kg，接下来了解你的生活方式。"
                    : "接下来了解你的时间安排、饮食和活动，选出最值得先试的一件事。"}
                </p>
              </>
            )}
            <button
              onClick={() => {
                show("");
                warn("");
              }}
            >
              {modal === "login" || modal === "choose" ? "取消" : "继续填写"}
            </button>
          </section>
        ) : account ? (
          <Account
            history={s.history}
            email={s.temporary ? "临时体验账户" : s.email}
            member={s.member}
            until={s.until}
            hasDraft={!!s.draft}
            back={() => {
              setAccount(false);
              setView(false);
              select(0);
            }}
            open={(id) => {
              select(s.history.findIndex((x) => x.id === id));
              setAccount(false);
              setView(true);
            }}
            remove={(reportId) => send("deleteReport", { reportId })}
          />
        ) : !d && r ? (
          <section>
            <div className="overview">
              <small>我的报告 · {r.date.slice(0, 10)}</small>
              <h1>
                BMI {h.bmi} · {h.category}
              </h1>
              <p>
                当前 {h.w} kg　目标 {h.t} kg
              </p>
              <p>
                相差 {Math.abs(h.t - h.w).toFixed(1)} kg · 目标 BMI{" "}
                {h.targetBMI}
              </p>
              {h.period && (
                <p className="reportPeriod">
                  {h.period.start} 起 ·{" "}
                  {h.period.weeks
                    ? h.period.weeks + " 周"
                    : "自动安排 " + h.period.requested + " 天"}
                  <br />
                  {h.period.observe
                    ? "习惯回顾日"
                    : h.period.short
                      ? "期望日改作阶段检查点"
                      : h.period.weeks
                        ? "期望达成日"
                        : "参考达成日"}{" "}
                  · {h.period.requestedDate}
                  {h.period.short && (
                    <>
                      <br />
                      所选期限短于参考周期，未加大热量调整。
                    </>
                  )}
                </p>
              )}
              {h.stage && <p>这是阶段性目标，目标 BMI 仍在正常范围外。</p>}
            </div>
            <article>
              {h.focus && (
                <>
                  <strong>优先行动 · {h.focus}</strong>
                  <p>{h.reason}</p>
                </>
              )}
              {h.tip}
              {!f && h.check && <p>完成标准 · {h.check}</p>}
              {!h.basic && (
                <small style={{ display: "block", marginTop: 12 }}>
                  食材示例请按过敏、忌口及医嘱替换。活动如有不适请停止。
                </small>
              )}
              {!h.focus && !h.basic && (
                <p>旧版报告未询问饮料等新问题，可重新测评补充。</p>
              )}
            </article>
            {f ? (
              <Insights key={r.id} full={f} summary={h} />
            ) : !h.basic ? (
              <div className="preview">
                <h2>会员报告包含什么？</h2>
                <p>01　能量拆解 · 每日消耗与参考摄入</p>
                <p>02　目标模拟或维持期观察</p>
                <p>03　五项行为反馈与优先顺序</p>
                <p>04　7 天尝试与下周调整方案</p>
              </div>
            ) : null}
            <details>
              <summary>这些结果是怎么算的？</summary>BMI = 体重（千克）÷
              身高（米）的平方。按中国成人标准分类。热量采用 Schofield
              公式结合活动水平估算，仅供参考。
              <a
                href="https://www.nhc.gov.cn/wjw/ylyjs/202412/b3d40e0141834897808ce6c9dce76a60/files/1736390749000_59785.pdf"
                target="_blank"
                rel="noreferrer"
              >
                查看《体重管理指导原则》中的 BMI 分类
              </a>
              {f?.factor && (
                <p>
                  活动系数 {f.factor} · 规则版本 {f.version}。
                  {f.days
                    ? f.timing
                      ? "参考周期按减重每周 0.5 kg 或增重每周 0.25 kg 计算。计划比参考周期长时，按参考天数与计划天数的比例缩小热量调整。仅为演示假设。"
                      : h.w > h.t
                        ? "按每周减少 0.5 kg 估算。"
                        : "按每周增加 0.25 kg 估算。"
                    : "采用维持体重的能量估算。"}
                </p>
              )}
            </details>
            {!h.basic && (
              <>
                <h2>{s.member ? "续费" : "解锁完整报告"}</h2>
                <p>
                  {s.simulation
                    ? "账户内所有适用报告同步解锁 · 模拟支付不会扣款"
                    : "暂未开放购买。已有会员请使用原邮箱登录。"}
                </p>
                {s.until && <p>会员到期日 {s.until.slice(0, 10)}</p>}
                {s.simulation && pending && (
                  <button onClick={() => pay()}>核对原订单</button>
                )}
                {s.simulation &&
                  !pending &&
                  [1, 3, 12].map((m) => (
                    <button key={m} onClick={() => pay(m)}>
                      {m} 个月 · ¥{m === 1 ? 29.9 : m === 3 ? 69.9 : 199}
                    </button>
                  ))}
              </>
            )}
            <hr />
            <button onClick={() => setAccount(true)}>管理历史报告</button>
            {s.draft ? (
              <button onClick={() => setView(false)}>继续测评</button>
            ) : (
              <>
                <p>
                  <label>
                    <input
                      type="checkbox"
                      checked={ok}
                      onChange={(e) => agree(e.target.checked)}
                    />{" "}
                    确认仍符合测评条件
                  </label>
                </p>
                {["全新测评", "沿用上次信息"].map((t, j) => (
                  <button
                    disabled={!ok}
                    key={t}
                    onClick={() => send("start", { confirm: ok, reuse: !!j })}
                  >
                    {t}
                  </button>
                ))}
              </>
            )}
          </section>
        ) : i === q.length ? (
          <>
            <small>最后一步 · 已全部填写</small>
            <h1>确认你的信息</h1>
            <p>点击任意一行修改，其他答案会保留。</p>
            <div className="groups">
              {["身体与目标", "生活习惯", "行动偏好"].map((name, k) => (
                <section key={name}>
                  <h2>
                    <em>0{k + 1}</em>
                    {name}
                  </h2>
                  {q.map(([title, ...opts], j) =>
                    (j < 6 ? 0 : j < 10 || j >= 12 ? 1 : 2) !== k ||
                    (j === 5 && a[0] === 2) ? null : (
                      <button
                        key={j}
                        onClick={() => go(j)}
                        aria-label={"修改" + labels[j]}
                      >
                        <small>{labels[j]}</small>
                        <b>
                          {opts[a[j]] ?? a[j]} {fields[j]?.unit}
                        </b>
                        <i aria-hidden>›</i>
                      </button>
                    ),
                  )}
                </section>
              ))}
            </div>
            {reviewPeriod && (
              <div className="period">
                <strong>
                  {reviewPeriod.weeks ? reviewPeriod.weeks + " 周" : "自动安排"}{" "}
                  {reviewPeriod.weeks || reviewPeriod.observe
                    ? "· " + reviewPeriod.requestedDate
                    : "· 会员报告显示参考日期"}
                </strong>
                <button onClick={() => go(a[0] === 2 ? 4 : 5)}>修改周期</button>
                <p>
                  {reviewPeriod.observe
                    ? "该日期用于回顾习惯。"
                    : reviewPeriod.short
                      ? "期望日作为阶段检查点，保留参考周期。"
                      : "预计按此周期规划，实际进度可能不同。"}
                </p>
              </div>
            )}
            <button className="cta" onClick={() => send("submit")}>
              生成报告
            </button>
          </>
        ) : (
          <>
            <small>
              {d
                ? "已自动保存 · " +
                  (a.filter((n) => n != null).length -
                    (a[0] === 2 && a[4] != null ? 1 : 0)) +
                  " / " +
                  (a[0] === 2 ? q.length - 1 : q.length)
                : "无需登录 · 完成后可查看免费摘要"}
            </small>
            {d && (
              <progress
                aria-label="测评进度"
                value={
                  a.filter((n) => n != null).length -
                  (a[0] === 2 && a[4] != null ? 1 : 0)
                }
                max={a[0] === 2 ? q.length - 1 : q.length}
              />
            )}
            <div key={i} className="step">
              <h1>{q[i][0]}</h1>
              <p className="prompt">{prompts[i]}</p>
              {i === 5 &&
              !invalid &&
              v &&
              a[3] &&
              ((a[0] === 0 && (v * 10000) / a[3] ** 2 >= 24) ||
                (a[0] === 1 && (v * 10000) / a[3] ** 2 < 18.5)) ? (
                <p>目标 BMI 仍在正常范围外，可以作为阶段性目标。</p>
              ) : null}

              <div className={!i ? "goals" : field ? "measure" : "choices"}>
                {q[i].length > 1 ? (
                  q[i].slice(1).map((t, j) => (
                    <button
                      className={v === j ? "active" : ""}
                      key={j}
                      aria-pressed={v === j}
                      onClick={() => pick(j)}
                    >
                      {!i && (
                        <span
                          className="art"
                          style={{ backgroundPosition: j * 50 + "% center" }}
                        />
                      )}
                      <i aria-hidden>
                        {v === j ? "✓" : String.fromCharCode(65 + j)}
                      </i>
                      {t}
                    </button>
                  ))
                ) : (
                  <>
                    <div className="quantity">
                      <input
                        min={target?.min ?? field.min}
                        max={target?.max ?? field.max}
                        disabled={target?.empty}
                        step={field.step}
                        inputMode={i === 1 ? "numeric" : "decimal"}
                        aria-describedby="range"
                        aria-invalid={invalid}
                        aria-label={q[i][0]}
                        type="number"
                        value={v ?? ""}
                        onChange={(e) => {
                          warn("");
                          pick(
                            e.target.value === ""
                              ? null
                              : Number(e.target.value),
                          );
                        }}
                      />
                      <b>{field.unit}</b>
                    </div>
                    <p
                      id="range"
                      className={invalid ? "invalid" : ""}
                      aria-live="polite"
                    >
                      {target ? (
                        <>
                          {target.reason && (
                            <>
                              {target.reason}
                              <br />
                            </>
                          )}
                          {target.range}
                        </>
                      ) : (
                        <>
                          {invalid ? "超出范围或格式有误，" : ""}
                          {hint(i)}
                        </>
                      )}
                    </p>
                  </>
                )}
              </div>
            </div>
            {planning && (
              <div className="period">
                <h2>
                  {a[0] === 2 ? "想维持多久再回顾？" : "希望用多久达到目标？"}
                </h2>
                <div className="presets">
                  {[0, 8, 12, 24].map((n) => (
                    <button
                      key={n}
                      aria-pressed={weeks === String(n)}
                      onClick={() => setWeeks(String(n))}
                    >
                      {n ? n + " 周" : "自动安排"}
                    </button>
                  ))}
                </div>
                <label>
                  自定周期{" "}
                  <input
                    aria-label="自定周期"
                    type="number"
                    min={1}
                    max={104}
                    step={1}
                    inputMode="numeric"
                    placeholder="1～104"
                    value={weeks === "0" ? "" : weeks}
                    onChange={(e) =>
                      setWeeks(e.target.value === "0" ? "" : e.target.value)
                    }
                  />{" "}
                  周
                </label>
                <div aria-live="polite">
                  {badWeeks ? (
                    <p className="invalid">
                      请填 1～104 的整数周，或点自动安排。
                    </p>
                  ) : preview && weeks === "0" && !preview.observe ? (
                    <p>
                      提交后按体重差自动安排周期，会员报告展示参考日期和进度模拟。
                    </p>
                  ) : preview ? (
                    <>
                      <p>
                        <strong>
                          {preview.observe
                            ? "回顾日"
                            : weeks === "0"
                              ? "参考日"
                              : "期望日"}{" "}
                          · {preview.requestedDate}
                        </strong>
                        　{preview.requested} 天
                      </p>
                      {preview.observe ? (
                        <p>
                          {a[0] === 2
                            ? "维持当前体重，自动安排为 4 周。"
                            : "按当前 BMI 仅安排习惯回顾，不推算达标日期。"}
                        </p>
                      ) : (
                        <p>
                          平均每周需{a[0] === 0 ? "减少" : "增加"}{" "}
                          {preview.rate} kg。
                        </p>
                      )}
                      {preview.short && (
                        <p className="invalid">
                          该期限短于模型参考周期。将这天作为阶段检查点，不会加大热量调整。
                        </p>
                      )}
                    </>
                  ) : (
                    <p>填好体重后查看预期日期。</p>
                  )}
                </div>
                <small>
                  以提交日为起点，按北京时间计算。完整评估后可能仅提供回顾日期。
                </small>
              </div>
            )}
            {target && (
              <div className="adjust">
                <button onClick={() => go(3)}>身高 {a[3]} cm</button>
                <button onClick={() => go(4)}>当前 {a[4]} kg</button>
                <button onClick={() => go(0)}>更改目标</button>
              </div>
            )}
            {!d && (
              <label>
                <input
                  type="checkbox"
                  checked={ok}
                  onChange={(e) => agree(e.target.checked)}
                />{" "}
                我确认年龄为 18～65 周岁，非孕期及哺乳期
              </label>
            )}
            <button
              className="cta"
              disabled={badWeeks || invalid || v == null || (!ok && !d)}
              onClick={start}
            >
              继续 →
            </button>
            {i > 0 && (
              <button onClick={() => go(i === 6 && a[0] === 2 ? 4 : i - 1)}>
                返回
              </button>
            )}
            {d && (
              <button
                onClick={() => {
                  if (confirm("替换当前草稿？"))
                    send("start", { confirm: true });
                }}
              >
                重新开始
              </button>
            )}
            {!d && (
              <section className="intro">
                <h2>你将获得什么？</h2>
                <p>免费查看 BMI 解读、目标差距与行动建议</p>
                <p>会员可查看每日能量拆解、习惯分析和首周行动计划</p>
              </section>
            )}
          </>
        )}
      </fieldset>
      <p role="alert">{error}</p>
      <small>仅供健康管理参考，不能代替专业医疗建议</small>
    </main>
  );
}
