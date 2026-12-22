# 知衡 · 体重管理测评系统

[![自动化测试](https://github.com/Dor1ng/zhiheng/actions/workflows/test.yml/badge.svg?branch=main)](https://github.com/Dor1ng/zhiheng/actions/workflows/test.yml)

**[打开公网评审站](https://43.136.89.131:8443/)**　选择「登录 → 一键体验演示」即可免邮箱体验。评审站也支持邮箱验证。请使用 8443 端口，正式站未开放模拟支付。

游客可以完成减重、增重或维持体重测评，查看摘要和历史记录。确认绑定后，注册账户可以通过模拟支付解锁完整报告。预测是规则估算，仅供产品演示。请使用虚构资料。

[接口手册](API.md) · [数据库结构](prisma/schema.prisma) · [AI 协作复盘](AI-REVIEW.md) · [评审清单](DELIVERY.md)

## 启动

使用 Windows x64、Node.js 24 和 npm。在项目目录打开 PowerShell，首次运行需要联网安装依赖。

~~~powershell
npm.cmd ci
npm.cmd run local
~~~

打开 [知衡首页](http://127.0.0.1:3017)。脚本自动启动本机 PostgreSQL（55438），应用 Prisma 迁移并启动 Next.js。数据保存在 .pg-local，重启可继续使用。再次启动只需第二条命令。保持终端开启，结束时按 Ctrl+C。

本地开发验证码写入 `.env.outbox/小写邮箱.txt`，不发邮件，也无法证明邮箱归属。请勿对外开放开发服务或数据库。

正式邮件登录、人机验证、反向代理限流与数据清理见 [部署说明](deploy/ACCOUNTS.md)。

### 以生产构建演示

安装依赖完成后执行以下命令。首次安装的 postinstall 会生成 Prisma Client。如果以后修改 Prisma 模型，请先停止使用该客户端的 Windows 服务，再运行 npx prisma generate，避免文件占用。

~~~powershell
npm.cmd run build
npm.cmd run demo
~~~

打开 [演示站](http://127.0.0.1:3018)。脚本使用独立的 .pg-demo 数据库（55436）和 demo_sid Cookie。点击登录后确认绑定，系统为本次访问创建独立临时账户。没有邮件或真实支付，退出后无法找回。该站与 3017 的数据互不相通。

正式部署演示环境需要单独的 PostgreSQL 和 HTTPS。设置 DATABASE_URL 和 ZHIHENG_DEMO=1，运行 npx prisma migrate deploy、npm run build 和 npm start。公网绝不能设置 DEMO_LOOPBACK 或 LOCAL_LOGIN。普通生产模式默认关闭模拟登录与模拟支付。不要将演示服务连接真实用户库。

### 评审站双登录

在独立评审数据库上同时设置 `ZHIHENG_DEMO=1` 和 `DEMO_EMAIL_LOGIN=1`，配置 SMTP 与独立 OTP_SECRET 后，用户可选择邮箱登录或一键体验。两者均可模拟支付。邮箱账户可以找回，临时体验账户退出即失效。演示数据、订单和会员均独立于正式站。正式站保持 `ZHIHENG_DEMO=0`。

使用 `python deploy/package-review.py` 生成独立安装包。评审站容器项目名为 zhiheng-demo，镜像为 zhiheng-review:dual，反向代理仅绑定 127.0.0.1:8081。安装包不含 .env 和测试邮件模块。部署前先核对 deploy/review-env.py 及 deploy/review-site.conf 的路径、IP 和证书位置。

## 五分钟验收

1. 用无痕窗口开始减重测评，选择 25 岁男性、175 cm、80 kg。中途刷新，确认能续填。目标填写 72 kg，完成剩余问题并核对答案。
2. 提交后查看免费摘要。在 3018 点击登录并确认绑定。若用 3017，可用 demo@example.org 和 `.env.outbox/demo@example.org.txt` 里的验证码，勾选绑定游客记录。
3. 选择季度会员并模拟支付。刷新后应仍能看到完整报告和行动卡片。3017 支持用相同邮箱再次登录查看历史。
4. 沿用上次信息重测，改为维持体重。目标应自动沿用当前体重，提交后两份报告均可查看。退出后游客无法看到该账户报告。

## 测评周期

减重或增重在目标体重页设置，维持在当前体重页设置。默认自动安排，支持 1～104 周。保存对应体重题时随 save 传整数 weeks，0 表示自动。日期以北京时间的提交日计算。可在确认页修改。

示例使用 175 cm、80 kg 减至 72 kg。选择 8 周时，第 56 天是检查点，计划仍用 112 天。选择 24 周时计划用 168 天。会员报告实线显示分阶段计划，虚线作匀速对照。维持或仅适用观察的用户只看到回顾日期。原有报告继续按保存时的版本展示。

交互参考 [NIDDK Body Weight Planner](https://www.niddk.nih.gov/bwp) 的期限选择以及 [MyFitnessPal](https://support.myfitnesspal.com/hc/en-us/articles/360032625391-How-does-MyFitnessPal-calculate-my-initial-goals/) 的每周变化量。知衡采用独立的演示规则，未复现其代谢模型。

## 个人中心与会员报告

减重和增重问卷共 16 题，维持体重跳过目标体重，共 15 题。第三版用因忙漏餐、午晚餐蔬菜、含糖饮料和有氧折合时间替换四道旧题。已有记录保留原始数据，沿用时重新询问这四题。旧版报告未采集的指标显示为未填写。

免费摘要展示 BMI、目标差距、优先行动、选择理由和完成标准。会员可以查看能量构成、进度模拟或维持期观察、五项行为反馈和首周计划。三次尝试后直接对照报告选下一步，点击次数分支只改变本页显示，不上传或保存。打印时保留所有分支。估算条件不满足时保留基础提示，不提供付费预测。详见[问卷与反馈设计依据](ASSESSMENT.md)。

右上角进入个人中心（会员显示会员中心）。资料取自最近一次完成的问卷，可按目标筛选及切换时间排序。删除前核对时间与目标。确认后服务端在同一事务中删除该报告与对应答案，不能恢复。其他报告、未完成的草稿和会员状态不受影响。

## 公网支付重放

评审附件提供三组独立的临时会话。A 组保留免费摘要，B 组已支付，C 组用于模拟回调。请在会话有效期内用 Bash 执行下面的 cURL 命令。将附件中的 sessionId 填入 SID，reportId 填入 REPORT，orderId 填入 ORDER。脚本先读取报告，再向 C 组的同一订单提交两次回调。请勿公开实际凭据。

~~~bash
BASE='https://43.136.89.131:8443'
A_SID='替换为A组会话'
A_REPORT='替换为A组报告'
B_SID='替换为B组会话'
B_REPORT='替换为B组报告'
C_SID='替换为C组会话'
C_REPORT='替换为C组报告'
C_ORDER='替换为C组订单'
report() {
  curl -fsS -b "demo_sid=$1" "$BASE/api/reports/$2"
  printf '\n'
}
report "$A_SID" "$A_REPORT"
report "$B_SID" "$B_REPORT"
report "$C_SID" "$C_REPORT"
for attempt in 1 2; do
  curl -fsS -b "demo_sid=$C_SID" -H 'Content-Type: application/json' \
    --data "{\"orderId\":\"$C_ORDER\"}" "$BASE/pay"
  printf '\n'
done
report "$C_SID" "$C_REPORT"
~~~

A 组应返回 `locked:true`，且没有 `full`。B 组返回 `locked:false` 和 `full.days=112`。C 组首次支付后 `member` 变为 true，两个支付响应的 `until` 相同。其他评审若已操作 C 组，再次执行仍能检查幂等性。要独立观察首次解锁，可从网页新建体验账户或使用下方本机脚本。会话过期返回 401，请重新生成测试会话。

### 支付中断后如何恢复

网页在调用 `/pay` 前将订单号写入当前标签页的 sessionStorage。若请求中断或支付成功后响应丢失，在同一标签页刷新并点击「核对原订单」。页面通过 `GET /api/orders/{id}` 查询订单归属与状态。已支付时重新读取会员权益，待支付时由用户确认后重试原单。核对期间暂不提供新套餐入口。退出登录或关闭标签页后不保证恢复，跨设备和在其他标签页主动新建的订单也不合并。

## 本机独立重放支付

保持演示服务运行，在另一个 PowerShell 窗口进入项目目录。以下脚本仅操作本机演示库，每次生成新的免费、已付费两组虚构会话，并验证重复回调。凭据写入 Git 忽略的 .demo-sessions.json，七天后失效，不要上传。测试使用 free 那一组重放支付，原 paid 组可直接查看完整响应。

~~~powershell
npm.cmd run demo:fixtures
$demo = Get-Content -Raw .demo-sessions.json | ConvertFrom-Json
$base = $demo.base
$free = $demo.free
$paid = $demo.paid
curl.exe -fsS -b "demo_sid=$($paid.sessionId)" "$base/api/reports/$($paid.reportId)" | ConvertFrom-Json | Select-Object locked,full
$cookie = "demo_sid=$($free.sessionId)"
$url = "$base/api/reports/$($free.reportId)"
curl.exe -fsS -b $cookie $url | ConvertFrom-Json | Select-Object locked,full
$body = @{orderId=$free.orderId} | ConvertTo-Json -Compress
1..2 | ForEach-Object {
  $body | curl.exe -fsS -b $cookie -H 'Content-Type: application/json' --data-binary '@-' "$base/pay" | ConvertFrom-Json | Select-Object member,until
}
curl.exe -fsS -b $cookie $url | ConvertFrom-Json | Select-Object locked,full
~~~

预期 paid 有 full。free 首次 locked 为 true，响应中没有 full。支付两次的 until 完全相同。支付后再次查询 free，locked 为 false 且包含 full。线上验收时用线上独立生成的测试会话与对应公网地址，不能沿用本机凭据。

## 架构与数据库

Next.js App Router + TypeScript，Node.js Route Handlers，Prisma + PostgreSQL。详见 [API 文档](API.md)。报告快照保留生成时的算法版本，草稿用 version 检测并发冲突。付费回调在同一事务内校验归属、更新订单和订阅。

~~~mermaid
erDiagram
    User ||--o{ Session : owns
    User ||--o{ Assessment : completes
    Assessment ||--o| Report : generates
    User ||--o{ Order : places
    User ||--o| Subscription : holds
~~~

[详细关系图](DELIVERY.md#数据模型) 包含独立的验证码和配额表。数据库定义见 [Prisma schema](prisma/schema.prisma)。报告内容由服务端按会员状态筛选，免费响应不含 full。

## 测试与边界

运行 **npm.cmd test** 即可执行本地算法、数据库接口和浏览器测试。测试使用独立数据库 .pg-integration（55437）、站点副本 .test-site（3987）和虚构数据。Windows 需要已安装 Chrome。其他系统需先安装 Playwright Chromium。只测规则可运行 npm.cmd run unit。完整本地验收使用 npm.cmd run verify，额外执行生产构建与隔离的正式模式和双登录演示测试（3988）。重新构建前应关闭使用同一 .next 的生产实例。

| 层次 | 验证重点 | 选择原因 |
| --- | --- | --- |
| health.test.mjs | BMI 分界、年龄和身高体重极值、缺失/类型错误、目标冲突、时间规划、旧题迁移和行动建议 | 防止异常数据生成貌似合理的报告 |
| flow.mjs | 非法 JSON、乱序、旧版本、并发更新、恢复、重复提交、非法数字与对象 | 验证服务端独立于前端校验，且同一版本只能写入一次 |
| flow.mjs | 登录换会话、跨账户报告及订单、订阅过期、支付前后字段、续费与重复支付 | 验证付费隔离和订单幂等性 |
| browser.mjs | 390 px 减重、768 px 增重与 1366 px 维持、刷新、改答案、登录、解锁、报告删除 | 覆盖真实用户路径与不同分支 |
| verify-demo.mjs | 生产构建下一键体验和邮箱登录（模拟 SMTP）、独立会话、免费与已付费报告、浏览器流程 | 防止开发模式通过但生产模式无法完成支付 |

[GitHub Actions](.github/workflows/test.yml) 在 push 与 pull request 上使用 PostgreSQL 16。若本地有单独的测试 DATABASE_URL，可在迁移和构建后执行 node verify-demo.mjs，要求 3988 未被占用。该脚本会创建虚构记录，只用于测试库。

### 尚未覆盖的场景与原因

- **大流量压测**：为避免影响公网评审站的正常使用，本次只在隔离测试库中验证并发写入和支付的一致性。要评估吞吐量和响应时间，还需要在与线上配置相当的独立环境中持续施压。
- **真机 iOS Safari**：当前自动化环境使用桌面浏览器引擎。本地用 Chromium 模拟不同屏幕尺寸，CI 另用 Firefox 和 WebKit 跑演示流程。移动端软键盘、触控和 Safari 地址栏变化对布局的影响仍需在真机上验证。
- **真实邮件投递与扣款**：为避免外部邮箱的投递延迟影响回归结果，自动化测试使用模拟邮件服务。公网评审站已手动验证收信、登录、模拟开通和刷新，并用临时账户重放同一订单。项目按题目要求模拟支付，不接入真实扣款。

最新 CI 结果见页首徽章。

### 补充回归

- `browser.mjs` 分别拦截支付请求和已提交成功的响应，刷新后断言只创建一份订单，并检查重试的订单号、支付状态和到期时间。仅验证同一订单的服务端幂等性无法覆盖前端误建第二单的风险。
- `flow.mjs` 在临时表上验证旧订单迁移，在测试库中检查非法套餐、支付时间与状态冲突、负版本号和负尝试次数均被数据库拒绝，并验证其他账户不能查询订单。

- `node verify-demo.mjs --formal` 使用生产构建、隔离测试库和模拟 SMTP。刻意保留 LOCAL_LOGIN=true，验证正式站仍禁用演示登录和模拟支付，检查会话 Cookie、跨站请求、媒体类型和退出失效。Turnstile 的动作、域名、配置和服务异常由单测模拟。
- `flow.mjs` 验证两份草稿冲突后保留任一份、同单并发重放、不同订单叠加和闰年月末。并发返回 409 时仅重试原订单，并核对最终到期日。
- 完成构建和测试库迁移后，可设 TEST_BROWSER 为 firefox 或 webkit，安装对应 Playwright 浏览器并运行 `node verify-demo.mjs --browser-only`。该命令跳过重复创建接口样例，仍会写入浏览器测试数据。
