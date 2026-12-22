# 知衡 · 全栈挑战评审清单

使用下方评审站可直接体验测评和模拟支付。附件内的会话仅用于接口对照，无需在网页中录入。

## 评审入口

| 项目 | 当前状态 |
| --- | --- |
| 演示站 | [公网双登录评审站](https://43.136.89.131:8443/) |
| 代码 | [Dor1ng/zhiheng](https://github.com/Dor1ng/zhiheng) |
| 支付对照 | [公网 cURL 示例](README.md#公网支付重放)，附件提供免费、已支付、回调专用三组会话 |
| 持续集成 | [工作流](.github/workflows/test.yml)，[运行记录](https://github.com/Dor1ng/zhiheng/actions/workflows/test.yml) |
| 说明 | [启动、支付重放与测试说明](README.md) · [接口](API.md) · [问卷](ASSESSMENT.md) · [AI 复盘](AI-REVIEW.md) |

## 推荐体验

1. 无痕窗口选减轻体重，填写 25 岁男性、175 cm、80 kg，刷新后检查续填。目标 72 kg，自选 8 周。期望日作为检查点，会员参考周期 112 天。
2. 提交前回改资料。生成免费摘要，观察锁定提示。选择「登录 → 一键体验演示」绑定虚构资料，或通过邮箱验证码登录并勾选绑定。
3. 选择季度模拟开通。查看能量拆解、曲线、习惯反馈和首周计划。刷新后应仍可查看。支付无需银行卡。
4. 进入会员中心筛选、查看或删除虚构报告。退出后返回匿名状态，下次测评才创建游客会话。临时账户不可重新登录，请勿用它保存个人资料。

## 数据模型

~~~mermaid
erDiagram
    User ||--o{ Session : owns
    User ||--o{ Assessment : submits
    Assessment ||--o| Report : generates
    User ||--o{ Order : places
    User ||--o| Subscription : holds
    User {
      string id PK
      string email UK
    }
    Session {
      string id PK
      string uid FK
      datetime expires
    }
    Assessment {
      string id PK
      string uid FK
      string draft UK
      int version
      json answers
      datetime created
      datetime updated
    }
    Report {
      string id PK,FK
      json result
    }
    Order {
      string id PK
      string uid FK
      int months
      boolean paid
      datetime createdAt
      datetime paidAt
    }
    Challenge {
      string email PK
      string digest
      int attempts
      datetime expires
    }
    Quota {
      string key PK
      int used
      datetime expires
    }
    Subscription {
      string uid PK,FK
      datetime until
    }
~~~

Challenge 在注册前就会创建，按邮箱记录验证码摘要和尝试次数。Quota 以限流范围和标识摘要计数。两者独立过期，无需关联已注册用户。详见[账户迁移](prisma/migrations/0002_accounts/migration.sql)。

[Prisma 模型](prisma/schema.prisma) 与 [初始化迁移](prisma/migrations/0001_init/migration.sql) 可直接核对外键与唯一约束。

订单状态由 paid 映射为 PENDING 或 PAID。旧订单不会补填无法核实的时间。详见[订单审计迁移](prisma/migrations/0003_order_audit/migration.sql)。

## 自动化验收

Node.js 24 环境中执行 `npm ci` 后运行 `npm test`。完整回归使用 `npm run verify`，涵盖生产构建、正式模式登录与支付禁用、PostgreSQL 并发、草稿合并、浏览器双登录和模拟支付。依赖、覆盖范围和未覆盖项见 [README](README.md#测试与边界)。
