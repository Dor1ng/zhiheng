# 知衡 · 全栈挑战评审清单

公网演示入口及临时凭据单独提供。正式提交文件按「【姓名】_全栈挑战_YYYYMMDD」命名，填写实际姓名与提交日。

## 评审入口

| 项目 | 当前状态 |
| --- | --- |
| 演示站 | [本机生产构建](http://127.0.0.1:3018)，公网演示已验证 |
| 代码 | [Dor1ng/zhiheng](https://github.com/Dor1ng/zhiheng) |
| 支付对照 | 免费与已付费测试会话由 npm run demo:fixtures 生成。线上 sessionId 和报告编号单独交付 |
| 持续集成 | [工作流](.github/workflows/test.yml)，[运行记录](https://github.com/Dor1ng/zhiheng/actions/workflows/test.yml) |
| 说明 | [启动、支付重放与测试说明](README.md) · [接口](API.md) · [问卷](ASSESSMENT.md) · [AI 复盘](AI-REVIEW.md) |

## 推荐体验

1. 无痕窗口选减轻体重，填写 25 岁男性、175 cm、80 kg，刷新后检查续填。目标 72 kg，自选 8 周。期望日作为检查点，会员参考周期 112 天。
2. 提交前回改资料。生成免费摘要，观察锁定提示。选择登录并确认绑定当前虚构资料。
3. 选择季度模拟开通。查看能量拆解、曲线、习惯反馈和首周计划。刷新后应仍可查看。支付无需银行卡。
4. 进入会员中心筛选、查看或删除虚构报告。退出后是新的游客会话。临时账户不可重新登录，请勿用它保存个人资料。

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
    }
    Subscription {
      string uid PK,FK
      datetime until
    }
~~~

[Prisma 模型](prisma/schema.prisma) 与 [初始化迁移](prisma/migrations/0001_init/migration.sql) 可直接核对外键与唯一约束。

## 上线前核对

- 独立演示数据库完成迁移，HTTPS 地址可从外部网络访问。关闭回环 HTTP 例外和本机验证码，打开独立演示模式。
- 用全新会话在公网完成测评、绑定、下单、支付、刷新，重放同一订单核对到期时间未延长。
- 另建两组仅含虚构数据的线上账号，记录免费与已付费 Cookie、报告编号和有效期。交付前确认可以访问，勿将凭据写入公开仓库或 CI 日志。
- 从评审可访问的 GitHub 链接核对提交、测试工作流和真实运行状态。将链接、线上会话与提交日期补入私下提交的副本。
