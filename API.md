# 知衡 HTTP 接口

Next.js App Router 的 Route Handlers 使用 Node.js 与 TypeScript。前端请求构造见 [endpoints.ts](app/endpoints.ts)，业务校验、权限投影和事务见 [server.ts](app/server.ts)。接口同源，POST/PATCH 只接受 application/json 对象。成功返回 200。客户端不传用户编号或会员状态。

评审基址为 `https://43.136.89.131:8443`。使用 `Cookie: demo_sid=<sessionId>`，报告 ID 与订单 ID 须属于同一会话对应的账户。参见 [公网重放示例](README.md#公网支付重放)。正式站禁止模拟下单与支付。

## 会话与结果

GET /api/session 只读。匿名用户首次成功开始测评才建立游客会话。浏览器自动携带 HttpOnly、SameSite=Lax Cookie。开发环境名为 sid，演示环境为 demo_sid。服务端有效期 7 天。登录后换发，退出后旧会话失效。HTTPS 演示应启用 Secure，只有本机开发和显式回环演示使用 HTTP。响应禁止缓存。

| 方法与路径 | 参数 | 返回 |
| --- | --- | --- |
| GET /api/session | 无 | 当前状态 |
| POST /api/auth/code | email | 仅返回 `{"sent":true}`。验证码 5 分钟内有效，最多试错 5 次，成功即失效 |
| POST /api/auth/login | email、code、claim，可选 keep、recover | 首次验证注册，后续登录同一账户。recover 为 true 时只找回已有账户并撤销旧会话。claim 为 true 才绑定游客记录。两份草稿发生冲突返回 400，指定 keep 为 guest 或 account 后重试 |
| POST /api/auth/demo | claim 必须为 true | 仅演示模式。把本次游客转成独立临时账户，退出后不可找回 |
| POST /api/auth/logout | {} | 无会话的匿名状态 |
| GET /api/subscriptions/me | 无 | member、until |
| GET /api/reports | 无 | history 数组 |
| GET /api/reports/{id} | 已完成测评 ID | 当前会话所属单份报告 |
| DELETE /api/reports/{id} | 无请求体 | 删除该报告与答案后返回当前状态 |

启用人机验证后，创建测评、请求验证码及演示登录还必须提交对应操作的 token。emailLogin 表示是否提供邮箱登录，temporary 为 true 表示退出后不能找回的体验账户。双登录演示站的邮箱登录与一键体验都使用 demo_sid，订单和会话只在评审库内有效。当前状态包含 simulation、可选 sitekey、demo、email、member、可选到期时间 until、draft 和 history。draft 为 null 或含 id、version、answers、weeks 的对象。会员状态由数据库的订阅到期时间与服务器当前时间比较得出。免费报告只投影基础字段，提示 locked 和 message。自选周期可看自己填写的期望日，自动预测日期、曲线、能量和行动方案不在免费响应中。仅适用基础提示的报告没有付费内容。

## 测评与订单

| 方法与路径 | 示例请求体 | 处理规则 |
| --- | --- | --- |
| POST /api/assessments | `{"confirm":true,"reuse":false}` | 创建草稿。替换现有草稿必须提供当前 id 和 version。reuse 沿用最近一次，重填体重并重设周期 |
| PATCH /api/assessments/{id}/answers | `{"version":0,"index":0,"value":0}` | 一次保存一道答案，更新 version。允许回改，不允许跳过空题 |
| POST /api/assessments/{id}/submit | `{"version":16}` | 使用最后一次保存返回的版本，重新校验答案并原子写入报告，完成后 draft 为 null |
| POST /api/orders | `{"months":3}` | 已登录账户可选 1、3、12，返回状态和 orderId |
| GET /api/orders/{id} | 当前账户的模拟订单 ID | 返回 orderId、months、status（PENDING 或 PAID）、createdAt、paidAt。时间为 ISO 8601 UTC，未知或尚未支付的时间为 null。其他账户的订单返回 404，正式模式禁止查询模拟订单 |
| POST /pay | `{"orderId":"替换为本次订单编号"}` | 校验订单归属，事务内标记已支付、记录首次支付时间并叠加自然月。重复回调不修改支付时间或重复续费。返回当前状态 |

题号及选项从 0 开始。0 题为减重、增重、维持。1 为 18～65 周岁整数，2 为性别，3 为 100～250 cm，4 和 5 为 25～350 kg，身高体重最多一位小数。目标还会校验方向与 BMI。维持跳过 5。体重目标题（维持时为 4）可传 weeks，0 表示自动，1～104 为自定整数周。其余题及选项以 [health.ts](health.ts) 为准。序号需传数值而非字符串。

最短完整示例见 [fixtures.mjs](fixtures.mjs)。依次提交以下 value，index 为数组位置，version 取上一响应。在无回改的减重示例中最终版本为 16。

~~~json
[0,25,0,175,80,72,0,0,2,0,0,1,2,1,2,2]
~~~

## 返回示例

以下为同一份报告在 GET /api/reports/{id} 返回的字段摘录。免费结果没有 full 键。非会员可看到目标体重和 BMI，不可看到实际模拟曲线、基础代谢或计划详情。

~~~json
{"locked":true,"message":"开通会员查看完整报告","summary":{"w":80,"t":72,"bmi":26.12,"category":"超重"}}
~~~

完成支付后再用同一 Cookie 查询。完整结果还包括计算依据、目标日期、分阶段点列以及行动计划。

~~~json
{"locked":false,"summary":{"w":80,"t":72,"bmi":26.12,"category":"超重"},"full":{"bmr":1897,"tdee":2845,"intake":2345,"days":112}}
~~~

## 错误与重试

业务错误形如 `{"error":"数据已更新，请刷新后核对"}`。400 表示字段、范围、顺序或必要确认错误。401 表示会话无效或需要登录。403 表示跨站请求或模式未启用。404 表示报告或订单不存在或不属于当前用户。409 表示草稿版本冲突、重复提交或事务竞争。415 表示媒体类型错误。429 表示达到配额。502 表示邮件投递请求失败。503 表示邮箱或人机验证服务未就绪。遇到 409 先 GET /api/session 核对最新答案和版本。支付响应中断时重放同一 orderId，避免重新建单导致重复续费。
