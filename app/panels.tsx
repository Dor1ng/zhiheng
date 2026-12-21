import { useState } from "react";
import { questions as q, plannedWeight } from "../health";
type Entry = {
  id: string;
  date: string;
  profile: { age: number; height: number; sex: number };
  summary: { goal: number; w: number; t: number; bmi: number };
};
const date = (value: string) =>
  new Date(value).toLocaleString("zh-CN", {
    timeZone: "Asia/Shanghai",
    hour12: false,
  });
export function Account({
  history,
  email,
  member,
  until,
  open,
  remove,
  back,
  hasDraft,
}: {
  history: Entry[];
  email: string | null;
  member: boolean;
  until: string | null;
  open: (id: string) => void;
  remove: (id: string) => void;
  back: () => void;
  hasDraft: boolean;
}) {
  const [goal, filter] = useState(-1),
    [oldest, sort] = useState(false);
  const latest = history[0],
    p = latest?.profile;
  const rows = history.filter((x) => goal === -1 || x.summary.goal === goal);
  if (oldest) rows.reverse();
  return (
    <section className="account">
      <div className="identity">
        <div className="avatar">{email?.[0]?.toUpperCase() || "访"}</div>
        <div>
          <strong>{email || "游客"}</strong>
          <br />
          <small>
            {member
              ? "知衡会员 · 有效至 " + date(until!)
              : email
                ? "普通账户"
                : "记录仅随当前游客会话保留，登录后可确认绑定"}
          </small>
        </div>
      </div>
      <h2>基本资料</h2>
      {p ? (
        <>
          <small>取自最近一次测评 · {date(latest.date)}</small>
          <div className="metrics">
            {[
              ["年龄", p.age + " 岁"],
              ["性别", q[2][p.sex + 1]],
              ["身高", p.height + " cm"],
              ["体重", latest.summary.w + " kg"],
            ].map(([l, v]) => (
              <div key={l}>
                <small>{l}</small>
                <strong>{v}</strong>
              </div>
            ))}
          </div>
        </>
      ) : (
        <p>完成测评后，这里会显示年龄、性别、身高和体重。</p>
      )}
      <div className="tools">
        <h2>历史报告 · {history.length}</h2>
        <select
          aria-label="按目标筛选"
          value={goal}
          onChange={(e) => filter(Number(e.target.value))}
        >
          {["全部目标", ...q[0].slice(1)].map((v, i) => (
            <option key={v} value={i - 1}>
              {v}
            </option>
          ))}
        </select>
        <button onClick={() => sort(!oldest)}>
          {oldest ? "最早优先" : "最新优先"}
        </button>
      </div>
      {rows.map(({ id, summary: h, date: time }) => (
        <div className="record" key={id}>
          <div>
            <strong>
              {q[0][h.goal + 1]} · {h.w} → {h.t} kg
            </strong>
            <br />
            <small>
              {date(time)} · BMI {h.bmi}
            </small>
          </div>
          <button onClick={() => open(id)}>查看报告</button>
          <button
            className="danger"
            onClick={() => {
              if (
                confirm(
                  "永久删除 " +
                    date(time) +
                    " 的" +
                    q[0][h.goal + 1] +
                    "报告及本次问卷答案？删除后无法恢复。",
                )
              )
                remove(id);
            }}
          >
            删除
          </button>
        </div>
      ))}
      {!rows.length && (
        <p>
          {history.length ? "没有符合筛选条件的报告。" : "还没有历史报告。"}
        </p>
      )}
      <button className="cta" onClick={back}>
        {hasDraft ? "继续测评" : latest ? "返回报告" : "开始测评"}
      </button>
    </section>
  );
}
type Full = {
  timing?: ReturnType<typeof import("../health").schedule>;
  plan: ReturnType<typeof import("../health").makePlan>;
  habits: number[];
  factor: number;
  bmr: number;
  tdee: number;
  intake: number;
  days: number;
  date: string;
  curve: { day: number; weight: number }[];
};
export function Insights({
  full: f,
  summary: h,
}: {
  full: Full;
  summary: Entry["summary"];
}) {
  const [day, choose] = useState(0);
  const [work, freq] = f.habits;
  const answer = (i: number, n: number, fallback: string) => {
    const label = q[i][n + 1];
    return !label || label === "不确定" ? fallback : label;
  };
  const [result, setResult] = useState<number | null>(null);
  const { first, second, support, dimensions } = f.plan;
  const week = [
    ["提前准备", first.prep],
    ["第一次尝试", first.action],
    [
      "找出卡点",
      "昨天完成了吗？完成了就保留原场景。没完成就换成简化版：" + first.easy,
    ],
    ["第二次尝试", "在同样的场景再试一次。" + support],
    [
      "决定是否简化",
      "前两次都没做到，就用简化版；至少做成一次，就沿用成功那次的安排。",
    ],
    [
      "第三次尝试",
      "在选好的场景完成最后一次尝试。原版或简化版做到任意一种都计一次。",
    ],
    [
      "决定下周怎么做",
      "只数第 2、4、6 天完成了几次。按下方对照表选下一步，不用提交记录。",
    ],
  ];
  const routes = [
    ["0 次", "下周只安排一次，先试简化版。" + first.easy],
    ["1～2 次", "保留成功那次的时间和地点，再试三次。" + support],
    ["3 次", first.next],
  ];
  const x = (d: number) => 10 + (280 * d) / f.days;
  const y = (weight: number) =>
    70 - (60 * (weight - Math.min(h.w, h.t))) / Math.abs(h.w - h.t);
  const at = (d: number) =>
    new Date(Date.parse(f.date) - (f.days - d) * 86400000)
      .toISOString()
      .slice(0, 10);
  const point = f.curve[Math.min(day, f.curve.length - 1)];
  return (
    <div className="insights">
      <div className="premium">
        <small>知衡会员 · 深度报告</small>
        <h2>每日参考摄入 {f.intake} kcal</h2>
        <p>
          按本次活动水平估算，
          {f.days
            ? "比每日消耗" +
              (f.intake < f.tdee ? "少" : "多") +
              Math.abs(f.intake - f.tdee) +
              " kcal"
            : "采用能量平衡情景"}
          。仅作模型演示，不作为饮食处方。
        </p>
      </div>
      <h2>01　每日消耗构成</h2>
      <div className="metrics">
        <div>
          <small>基础代谢</small>
          <strong>{f.bmr} kcal</strong>
        </div>
        <div>
          <small>活动系数</small>
          <strong>× {f.factor}</strong>
        </div>
        <div>
          <small>每日总消耗</small>
          <strong>{f.tdee} kcal</strong>
        </div>
      </div>
      <p>
        你选择了「{answer(6, work, "未记录")}」和每周运动「
        {answer(7, freq, "未记录")}
        」。模型按这两项选择活动系数，再乘以基础代谢。实际强度、时长和身体组成可能影响结果。
      </p>
      <h2>02　{f.days ? "目标进度模拟" : "维持期观察"}</h2>
      {f.days ? (
        <article>
          <strong>
            预计 {f.days} 天 · {f.date}
          </strong>
          {f.timing && (
            <p>
              模型参考日 {f.timing.referenceDate} · {f.timing.reference} 天
              <br />
              {f.timing.short
                ? "期望日早于参考日，保留为检查点。"
                : f.days > f.timing.reference
                  ? "按你选择的较长周期，调低每日热量变化幅度。"
                  : "按模型参考周期安排。"}
            </p>
          )}
          <div className="axis">
            <b>{h.w} kg</b>
            <b>{h.t} kg</b>
          </div>
          <svg
            viewBox="0 0 300 80"
            aria-label={
              f.timing ? "分阶段体重计划，虚线为匀速参考" : "历史线性体重模拟"
            }
          >
            <path
              d={"M10 " + y(h.w) + " L290 " + y(h.t)}
              stroke="#9caeb6"
              strokeWidth="1.2"
              strokeDasharray="4 3"
            />
            {f.timing?.short && (
              <line
                x1={x(f.timing.requested)}
                x2={x(f.timing.requested)}
                y1={3}
                y2={77}
                stroke="#bc652a"
                strokeDasharray="2 2"
              />
            )}
            <polyline
              points={f.curve
                .map((p) => x(p.day) + "," + y(p.weight))
                .join(" ")}
              stroke="#14877b"
              fill="none"
              strokeWidth="2.5"
              strokeLinejoin="round"
            />
            <circle
              cx={x(point.day)}
              cy={y(point.weight)}
              r="5"
              fill="#795899"
              stroke="white"
            />
          </svg>
          <input
            aria-label="模拟周次"
            type="range"
            min="0"
            max={f.curve.length - 1}
            value={day}
            onChange={(e) => choose(+e.target.value)}
          />
          <strong>
            第 {point.day} 天 · {at(point.day)} · {point.weight} kg
          </strong>
          {f.timing ? (
            <>
              <p>
                拖动查看计划。绿色实线为阶段目标，灰色虚线为匀速对照。
                {f.timing.short ? "橙色竖线是你的期望日。" : ""}
              </p>
              {f.days >= 4 && (
                <div className="stages">
                  {["适应", "推进", "巩固"].map((title, j) => {
                    const d = Math.round(f.days * [0.25, 0.75, 1][j]);
                    const w = plannedWeight(h.w, h.t, d / f.days);
                    return (
                      <div key={title}>
                        <b>{title}期末</b>
                        <br />
                        {at(d)}
                        <br />
                        {+w.toFixed(2)} kg
                      </div>
                    );
                  })}
                </div>
              )}
              <small>
                前 25% 时间安排 20% 的变化量，中间一半安排 60%，最后 25%
                安排剩余
                20%。这是计划示意，无法预测个人生理变化。实际进度可能波动。
              </small>
            </>
          ) : (
            <p>旧版报告按固定周速度线性估算。</p>
          )}
        </article>
      ) : (
        <article>
          {h.goal === 2
            ? "你选择了维持体重。"
            : "当前 BMI 在成人正常范围内，本模型只展示维持情景，不推算增减重日期。"}
          可在相同条件下记录体重，并结合活动与作息回顾一周的变化。
        </article>
      )}
      <h2>03　哪些习惯值得先调整？</h2>
      <div className="signals">
        {dimensions.map((x) => (
          <div key={x.name}>
            <span>{x.name}</span>
            <b>{x.value}</b>
            <small data-focus={x.status === "本周优先"}>{x.status}</small>
          </div>
        ))}
      </div>
      <p>
        按自报频率及体重目标安排尝试顺序。标签只描述本次回答，不是疾病风险评分。蔬菜频率不能代替摄入量。
      </p>
      <details>
        <summary>为什么这样判断？</summary>
        <p>
          先处理频繁漏餐，再综合甜饮、蔬菜、有氧活动和久坐情况。增重且体重偏低时也考虑加餐。排序与三次尝试是知衡的产品规则，未作临床验证。
        </p>
        <p>
          有氧折合按中等强度分钟数加两倍高强度分钟数计算。成人每周 150
          分钟是有氧活动的参考下限，不能代替完整运动评估。
        </p>
        <a
          href="https://www.who.int/europe/news-room/fact-sheets/item/physical-activity/"
          target="_blank"
          rel="noreferrer"
        >
          WHO 身体活动建议
        </a>{" "}
        ·{" "}
        <a
          href="https://wjw.fujian.gov.cn/ztzl/jkjy/jkzgxd/202206/t20220615_5930367.htm"
          target="_blank"
          rel="noreferrer"
        >
          中国居民膳食指南
        </a>
      </details>
      <h2>04　用一周试一件事</h2>
      <article>
        <strong>{first.title}</strong>
        <p>怎样算完成？{first.check}</p>如果做不到，试简化版。{first.easy}
      </article>
      <ol className="week">
        {week.map(([label, text], j) => (
          <li key={label}>
            <strong>
              第 {j + 1} 天 · {label}
            </strong>
            <div>{text}</div>
          </li>
        ))}
      </ol>
      <div className="decision">
        <h2>三次机会，完成了几次？</h2>
        <p>
          现在就能查看所有分支。点选可突出对应方案，无需回填，选择不会上传或保存。
        </p>
        {routes.map(([label, text], i) => (
          <button
            key={label}
            aria-pressed={result === i}
            onClick={() => setResult(i)}
          >
            <b>{label}</b>
            {text}
          </button>
        ))}
        {second && (
          <details>
            <summary>这一项稳定后，再看下一项</summary>
            <p>{second.reason}</p>
            {second.action}
            <p>完成标准 · {second.check}</p>
          </details>
        )}
        <button className="print" onClick={() => window.print()}>
          打印报告或另存为 PDF
        </button>
      </div>
    </div>
  );
}
