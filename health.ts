export const questions = [
  ["你的体重目标是？", "减轻体重", "增加体重", "维持体重"],
  ["你今年多少周岁？"],
  ["你的性别是？", "男", "女"],
  ["身高是多少厘米？"],
  ["当前体重是多少千克？"],
  ["目标体重是多少千克？"],
  [
    "过去一周，工作或学习时以哪种活动为主？",
    "主要久坐",
    "经常走动",
    "重体力活动",
  ],
  ["过去 7 天，你主动运动了几次？", "0～2 次", "3～4 次", "5 次及以上"],
  [
    "过去 7 天，有几天因忙碌或来不及而漏掉正餐？",
    "0 天",
    "1～2 天",
    "3 天及以上",
  ],
  ["过去 7 天，有几天午餐和晚餐都吃了蔬菜？", "0～2 天", "3～5 天", "6～7 天"],
  [
    "执行体重管理计划时，你最大的困难是什么？",
    "时间少",
    "动力不足",
    "难以坚持",
  ],
  ["通常能为一次活动留出多长时间？", "10 分钟", "20 分钟", "30 分钟"],
  ["过去 7 天，有几天喝过含糖饮料？", "0 天", "1～3 天", "4～7 天"],
  [
    "过去 7 天，中高强度有氧活动折合多少分钟？",
    "0 分钟",
    "1～89 分钟",
    "90～149 分钟",
    "150 分钟及以上",
  ],
  [
    "过去 7 天，连续坐着时你通常多久会起身？",
    "不到 1 小时",
    "1～2 小时",
    "超过 2 小时",
  ],
  [
    "过去 7 天，你的正餐主要来自哪里？",
    "自己做饭",
    "单位或学校食堂",
    "外卖或餐馆",
  ],
].map((q, i) => (i >= 8 ? [...q, "不确定"] : q));
export const prompts = [
  "按你目前最想实现的目标选择。",
  "按已满的周岁填写，用于选择代谢估算的年龄段。",
  "用于选择基础代谢估算公式中的参数。",
  "填写最近一次脱鞋测量的身高。",
  "尽量使用近期同一时间、同一台秤的读数。",
  "系统会结合身高和当前体重计算可填写范围。",
  "不计专门锻炼的时间。办公室伏案选主要久坐，站立服务或巡走选经常走动。",
  "计入有意识安排的快走、骑行、力量训练等。同一场训练只算一次。",
  "只算原本打算吃、最后没吃的一餐。推迟但仍吃了不算，一天漏两餐也只算一天。",
  "两餐都要有实际吃到的蔬菜，葱花等点缀不算。这题看出现频率，不估算克数。",
  "选影响最大的一项，用于设计遇到困难时的备选方案。",
  "请选择忙碌时也能安排的时长。",
  "包括加糖奶茶、汽水和加糖咖啡。不算白水和无糖茶，同一天喝多次只算一天。",
  "能说话但唱不了歌按中等强度算，只能说几个字就要换气按高强度算。高强度分钟数乘 2 再相加，例如快走 60 分钟加高强度跑 20 分钟，合计 100 分钟。计入通勤和工作中的有氧活动。",
  "包括办公、通勤和看屏幕的时间。按最常见的一段估算。",
  "按午餐和晚餐出现次数最多的来源选择，用于匹配你能实际买到的搭配。",
];
export type Answers = (number | null)[];
const weight = { min: 25, max: 350, unit: "kg", step: 0.1 };
export const fields: Record<number, typeof weight> = {
  1: { min: 18, max: 65, unit: "周岁", step: 1 },
  3: { min: 100, max: 250, unit: "cm", step: 0.1 },
  4: weight,
  5: weight,
};
export function hint(i: number) {
  const m = fields[i];
  return m
    ? `请输入 ${m.min}～${m.max} ${m.unit}，${m.step === 1 ? "仅限整数" : "最多一位小数"}`
    : "请选择一个选项";
}
export function valid(i: number, v: unknown): v is number {
  if (typeof v !== "number" || !Number.isFinite(v) || !questions[i])
    return false;
  const m = fields[i];
  if (m)
    return (
      Number.isInteger(m.step === 1 ? v : v * 10) && v >= m.min && v <= m.max
    );
  return Number.isInteger(v) && v >= 0 && v < questions[i].length - 1;
}
export function targetRange(a: Answers, v: number | null) {
  const [goal, , , height, current] = a;
  if (!height || !current || goal == null || goal === 2) return;
  const square = Math.round(height * 10) ** 2;
  const min =
    goal === 0
      ? Math.max(250, Math.ceil((185 * square) / 1e6))
      : Math.round(current * 10) + 1;
  const max =
    goal === 0
      ? Math.round(current * 10) - 1
      : Math.min(3500, Math.ceil((240 * square) / 1e6) - 1);
  const empty = min > max;
  const range = empty ? "" : `可填 ${min / 10}～${max / 10} kg，最多一位小数`;
  let reason = "";
  if (empty)
    reason = `按身高 ${height} cm 和当前体重 ${current} kg，没有符合本测评规则的${goal === 0 ? "减重" : "增重"}目标。请核对数据或改选维持体重。`;
  else if (v != null) {
    if (!valid(5, v)) reason = hint(5);
    else if (goal === 0 ? v >= current : v <= current)
      reason = `目标体重应${goal === 0 ? "低" : "高"}于当前体重 ${current} kg。`;
    else if (v < min / 10 || v > max / 10)
      reason = `身高 ${height} cm 时，${v} kg 对应的 BMI ${goal === 0 ? "低于 18.5" : "达到或超过 24"}，不符合本测评的${goal === 0 ? "减重" : "增重"}规则。`;
  }
  return { min: min / 10, max: max / 10, empty, range, reason };
}
export function change(old: Answers, i: number, v: number) {
  if (!Number.isInteger(i) || !valid(i, v)) throw Error(hint(i));
  let a = old.slice();
  a[i] = v;
  if (a[0] === 2) a[5] = a[4];
  else if (i === 0 && old[0] !== v) a[5] = null;
  const check = targetRange(a, a[5]);
  if (a[5] != null && check?.reason) {
    if (i === 5) throw Error(check.reason + check.range);
    a[5] = null;
  }
  return a;
}
export function chinaDay(now: number, days: number) {
  return new Date(now + 8 * 3600000 + days * 86400000)
    .toISOString()
    .slice(0, 10);
}
export function checkWeeks(value: unknown): number {
  if (value === 0) return 0;
  if (
    typeof value !== "number" ||
    !Number.isInteger(value) ||
    value < 1 ||
    value > 104
  )
    throw Error("请填写 1～104 的整数周");
  return value;
}
export function schedule(
  a: Answers,
  weeks: number,
  now: number,
  basic = false,
) {
  const goal = a[0],
    w = a[4]!,
    t = a[5]!,
    bmi = (w * 10000) / a[3]! ** 2;
  const observe =
    basic || goal === 2 || bmi < 16 || bmi > 40 || (bmi >= 18.5 && bmi < 24);
  const reference = observe
    ? 0
    : Math.ceil(Math.abs(t - w) * (goal === 0 ? 14 : 28) - 1e-8);
  const requested = checkWeeks(weeks) * 7 || reference || 28;
  const days = observe ? 0 : Math.max(reference, requested);
  return {
    start: chinaDay(now, 0),
    weeks,
    requested,
    requestedDate: chinaDay(now, requested),
    observe,
    rate: observe ? null : +((Math.abs(t - w) * 7) / requested).toFixed(3),
    reference,
    referenceDate: reference ? chinaDay(now, reference) : null,
    days,
    short: days > requested,
    date: days ? chinaDay(now, days) : null,
  };
}
export function plannedWeight(w: number, t: number, ratio: number) {
  // 前后各四分之一时间分配 20% 的变化量，中段分配 60%。
  const portion =
    ratio < 0.25
      ? 0.8 * ratio
      : ratio <= 0.75
        ? 0.2 + 1.2 * (ratio - 0.25)
        : 0.8 + 0.8 * (ratio - 0.75);
  return +(w + (t - w) * portion).toFixed(3);
}
export function assess(input: Answers, now = Date.now(), weeks = 0) {
  let a = Array(questions.length).fill(null);
  for (let i = 0; i < questions.length; i++) a = change(a, i, input[i]!);
  const [goal, age, sex, h, w, t, d, f] = a;
  const bmi = (w * 10000) / (h * h);
  const targetBMI = (t * 10000) / (h * h);
  const factor = [
    [1.5, 1.7, 1.7],
    [1.7, 1.7, 2],
    [2, 2, 2],
  ][d][f];
  const [m, c] = [
    [15.057, 692.2],
    [11.472, 873.1],
    [11.711, 587.7],
    [14.818, 486.6],
    [8.126, 845.6],
    [9.082, 658.5],
  ][sex * 3 + (age < 30 ? 0 : age < 60 ? 1 : 2)];
  const bmr = m * w + c,
    tdee = bmr * factor;
  const maintain = goal === 2 || (bmi >= 18.5 && bmi < 24);
  const baseline = maintain ? 0 : goal === 0 ? -500 : 300;
  const basic = tdee + baseline < bmr || bmi < 16 || bmi > 40;
  const timing = schedule(a, weeks, now, basic);
  const { days } = timing;
  const intake = tdee + (days ? (baseline * timing.reference) / days : 0);
  const plan = basic ? null : makePlan(a);
  return {
    summary: {
      period: {
        start: timing.start,
        weeks,
        requested: timing.requested,
        requestedDate: timing.requestedDate,
        short: timing.short,
        observe: timing.observe,
        rate: timing.rate,
      },
      w,
      t,
      bmi: Math.floor(bmi * 100) / 100,
      goal,
      targetBMI: Math.floor(targetBMI * 100) / 100,
      stage:
        (goal === 0 && targetBMI >= 24) || (goal === 1 && targetBMI < 18.5),
      category:
        bmi < 18.5
          ? "体重过低"
          : bmi < 24
            ? "正常"
            : bmi < 28
              ? "超重"
              : "肥胖",
      basic,
      tip: basic
        ? "无法可靠估算，请核对数据并咨询专业人士"
        : plan!.first.action,
      focus: plan?.first.title ?? null,
      reason: plan?.first.reason ?? null,
      check: plan?.first.check ?? null,
    },
    full: basic
      ? null
      : {
          factor,
          version: 4,
          timing,
          curve: days
            ? Array.from(
                { length: Math.ceil(days / (days < 28 ? 1 : 7)) + 1 },
                (_, j) => {
                  const day = Math.min(j * (days < 28 ? 1 : 7), days);
                  return {
                    day,
                    weight: plannedWeight(w, t, day / days),
                  };
                },
              )
            : [],
          bmr: Math.round(bmr),
          tdee: Math.round(tdee),
          intake: Math.round(intake),
          days,
          date: timing.date,
          plan,
        },
  };
}

const revised = [8, 9, 12, 13];
export function readQuiz(raw: unknown): Answers {
  const legacy = Array.isArray(raw);
  const values = legacy ? raw : (raw as { values: Answers }).values;
  return questions.map((_, i) =>
    legacy && revised.includes(i) ? null : (values[i] ?? null),
  );
}
export function makePlan(a: Answers) {
  const [
    goal,
    ,
    ,
    ,
    ,
    ,
    ,
    ,
    miss,
    veg,
    barrier,
    time,
    sweet,
    minutes,
    sitting,
    source,
  ] = a;
  const label = (i: number) =>
    a[i] == null ? "未填写" : questions[i][a[i]! + 1];
  const where = ["在家做饭", "去食堂", "点外卖或下馆子"][source!] || "安排午餐";
  const meal =
    [
      "用冷冻蔬菜、鸡蛋和米饭做一碗蔬菜蛋炒饭",
      "选米饭、番茄炒蛋和一份青菜",
      "点一份有米饭、鸡肉和单独一份蔬菜的套餐，缺菜时加点青菜",
    ][source!] || "选一份带主食、蛋或豆腐和蔬菜的简餐";
  const walk = time === 1 ? 20 : time === 2 ? 30 : 10;
  const actions = [
    {
      key: "meal",
      rank: miss === 2 ? 100 : miss === 1 ? 65 : 0,
      title: "先保住容易漏掉的那一餐",
      reason:
        "过去一周有 " +
        label(8) +
        " 因忙漏餐。先解决没时间买或做的问题，再调整搭配。",
      prep: "选上周最容易漏掉的一餐，在通常开饭前 15 分钟设提醒，把备选餐放进购物清单。",
      action:
        "下次这顿饭可能被工作挤占时，" +
        meal +
        "。提前准备好，不等忙完再决定吃什么。",
      check: "原本准备吃的这顿正餐实际吃到了，就算完成。",
      easy: "把备用餐改成随手能买到的全麦面包、常温奶或无糖豆浆和水果，提前放在常用地点。",
      next: "保留这顿的备选搭配，给另一个容易被打断的时段也选好备选餐。",
    },
    {
      key: "drink",
      rank: sweet === 2 ? 90 : sweet === 1 ? 38 : 0,
      title: "换掉一杯习惯性甜饮",
      reason:
        "你在过去一周有 " +
        label(12) +
        " 喝过含糖饮料。改变点单默认项，比每天临时做选择更容易重复。",
      prep: "找出最常点的那杯饮料，把无糖选项存成常用订单，或在桌上放好水杯。",
      action:
        "下一次" +
        where +
        "时，把随餐甜饮换成白水或无糖茶。若平时是下午喝，就在下午替换。",
      check: "选定的时段没有喝含糖饮料就算完成，不用为了测试特意点饮料。",
      easy: "先取消套餐默认饮料，单点一杯白水。只改一个固定场景。",
      next: "下周沿用默认选项，再试一次聚餐时主动点无糖饮品。",
    },
    {
      key: "veg",
      rank: veg === 0 ? 80 : veg === 1 ? 48 : 0,
      title: "让缺菜的一餐有蔬菜",
      reason:
        "上周午晚餐都有蔬菜的日子为 " +
        label(9) +
        "。先提高出现频率，不能据此判断你吃够了多少克。",
      prep: "选午餐和晚餐中更常缺菜的那顿，提前选好一道蔬菜。",
      action: "下一次" + where + "时，" + meal + "。保留主食和蛋白质食物。",
      check: "选中的那一餐实际吃到一份蔬菜，不只吃到点缀，就算完成。",
      easy: "没有合适的菜时，配一份洗净即食的黄瓜或番茄。",
      next: "把同样的选餐顺序带到另一顿正餐，轮换一种不同颜色的蔬菜。",
    },
    {
      key: "move",
      rank: minutes === 0 ? 75 : minutes === 1 ? 58 : minutes === 2 ? 40 : 0,
      title: "把活动拆到已有行程里",
      reason:
        "你上周有氧活动折合 " +
        label(13) +
        "，低于每周 150 分钟的成人参考下限。先试一个能重复的短时段。",
      prep: "在一段固定通勤或午休里选一条平坦路线，准备一条室内备用路线。",
      action:
        "午休时留出 " +
        walk +
        " 分钟步行，先轻松走，适应后再尝试能说话但不能唱歌的速度。可分段，不强求强度。",
      check:
        "按舒适速度走完预定时段算完成。只有实际达到中等强度的分钟才计入有氧参考量。",
      easy: "改为出门前或午休时轻松走 5 分钟，先让路线固定下来。",
      next: "如果过程舒适，下周保留路线，任选一次延长 5 分钟。出现不适就停下。",
    },
    {
      key: "sit",
      rank: sitting === 2 ? 60 : sitting === 1 ? 25 : 0,
      title: "给最长的一段坐姿加个间隔",
      reason:
        "你通常连续坐 " +
        label(14) +
        " 才起身。把活动放到这段时间中间，容易记住。",
      prep: "选最长的一段办公或看屏幕时间，在中间设一个提醒。",
      action: "提醒响起时起身接水，沿走廊走 2 分钟再回来。",
      check: "在这段久坐结束前主动起身一次就算完成。",
      easy: "把水杯放在需要站起来才能拿到的位置。",
      next: "保留这个间隔，再给另一段长时间看屏幕的场景加一次起身机会。",
    },
    {
      key: "gain",
      rank: goal === 1 && (a[4]! * 10000) / a[3]! ** 2 < 18.5 ? 85 : 0,
      title: "在两餐之间安排一份加餐",
      reason:
        "你希望增重，当前 BMI 低于 18.5。先试小份加餐，观察是否挤占下一顿正餐。",
      prep: "选两餐间隔最长的时段，备好能耐受的酸奶或豆浆和面包。",
      action:
        "在这两餐中间试一小份酸奶配全麦面包，按食欲调整。若近期无意减重，请先就医评估。",
      check: "能舒适地吃下加餐，而且下一餐仍能正常吃，就算完成。",
      easy: "减小加餐份量，或把时间向前移，离下一餐更远一些。",
      next: "保留不影响正餐的份量和时段，换一种自己能耐受的搭配。",
    },
    {
      key: "steady",
      rank: 1,
      title: "给忙碌日准备固定搭配",
      reason: "这次没有识别到更优先的明确改变项。未确定的答案不会按达标处理。",
      prep: "选一顿日程最容易变化的正餐，提前确定备选组合。",
      action: "下次" + where + "时可以这样搭配，" + meal + "。",
      check: "同一顿吃到主食、蛋白质食物和蔬菜三类就算完成。",
      easy: "把搭配简化成全麦面包、鸡蛋和洗净的番茄。",
      next: "把可行的搭配保存为忙碌日菜单，换一道菜再试。",
    },
  ]
    .filter((x) => x.rank > 0)
    .sort((x, y) => y.rank - x.rank);
  const first = actions[0];
  const support =
    [
      "时间少时，提前把准备动作放到前一天晚上。",
      "动力不足时，请一位朋友和你同时试一次，结束后互发一句完成情况。",
      "容易中断时，把下一次尝试写进日历。错过一次不用补做两次。",
    ][barrier!] || "把第一次尝试安排在最熟悉的日常场景。";
  const dimensions = [8, 9, 12, 13, 14].map((i, j) => ({
    name: ["因忙漏餐", "午晚餐都有菜", "含糖饮料", "有氧折合", "连续坐姿"][j],
    value: label(i),
    status:
      a[i] == null || label(i) === "不确定"
        ? "暂不判断"
        : first.key === ["meal", "veg", "drink", "move", "sit"][j]
          ? "本周优先"
          : [miss === 0, veg === 2, sweet === 0, minutes === 3, sitting === 0][
                j
              ]
            ? "可保持"
            : "可改善",
  }));
  return {
    first,
    second: actions[1]?.key === "steady" ? null : (actions[1] ?? null),
    support,
    dimensions,
  };
}
