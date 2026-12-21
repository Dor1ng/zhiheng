# 知衡账户与维护

## 更新现有演示站

保留服务器项目目录中的 .env 和 pgdata，先备份数据库。不要将生产服务接到演示库。下面的命令假设更新包在 /home/ubuntu，且项目目录仍是 zhiheng-server。

```sh
cd /home/ubuntu/zhiheng-server
umask 077
sudo docker compose exec -T db pg_dump -U postgres -Fc zhiheng > "../zhiheng-$(date +%Y%m%d-%H%M%S).dump" &&
tar -xzf ../zhiheng-accounts.tar.gz --strip-components=1 &&
bash deploy/start.sh
sudo docker compose exec proxy nginx -t
sudo docker compose exec web node deploy/cleanup.mjs
```

启动脚本自动执行 Prisma 迁移。默认继续演示登录和模拟支付。容器 Nginx 只监听宿主机回环地址，宿主机 HTTPS 代理必须配置 `proxy_set_header X-Real-IP $remote_addr;` 覆盖外部同名头。不要公开 8080 或 3000。若绕过此代理，请关闭 TRUST_PROXY，此时应用共享一个来源配额。

## 开通正式账户

使用独立部署目录、数据库和 HTTPS 入口。与演示并存时修改 compose 的项目名和回环端口。首次用 start.sh 创建数据库密码后，在开放流量前编辑权限为 600 的 .env，保留原有两个数据库密码。SMTP 账号需有发信权限，发件地址需由服务商授权。用 openssl rand -hex 32 在服务器生成 OTP_SECRET，所有实例共用。不要上传 .env、邮箱授权码、备份或测试收件目录。

```dotenv
ZHIHENG_DEMO=0
SMTP_HOST=替换成服务商主机
SMTP_PORT=465
SMTP_USER=发信账户
SMTP_PASS='替换为授权码'
SMTP_FROM=替换为发件邮箱
OTP_SECRET=替换为生成的随机值
```

使用 [Nodemailer SMTP](https://nodemailer.com/smtp) 的 465 TLS 或 587 强制 STARTTLS。修改后执行 `sudo docker compose up -d --no-build --wait`。正式模式禁用模拟订单和付款。用自己的邮箱收码、登录、退出、再次登录，核对报告。找回账户需要能接收原邮箱邮件，验证后旧设备全部退出。演示账户不能转为正式账户。

## 防刷

按来源限制每小时最多发送邮件 20 次、验证 60 次、演示登录 10 次、开始测评和下单各 30 次。邮箱至少间隔 60 秒，每小时最多 5 次。全站发信每小时最多 300 次，开始测评与创建演示账户合计每小时最多 1000 次。配额按首次请求起算，失败请求也可能消耗配额。[Nginx](https://nginx.org/en/docs/http/ngx_http_limit_req_module.html) 对 API 和支付每个来源每秒 8 次，突发队列 30，超限返回 429。

可选 [Turnstile](https://developers.cloudflare.com/turnstile/get-started/server-side-validation/) 需在 .env 同时设置 TURNSTILE_SITE_KEY、TURNSTILE_SECRET 和 TURNSTILE_HOSTNAME（仅主机名）。留空时只用配额与限流。启用前核对站点授权和目标网络可达性。开始测评、演示登录和发码均由服务端核对动作与主机名。配置不完整时阻止操作。

## 数据保留

maintenance 每小时运行，默认只预览。用 `sudo docker compose logs --tail 5 maintenance` 查看数量。确认备份和预览后，在 .env 中设置 CLEANUP_APPLY=1 并执行 `sudo docker compose up -d --no-build maintenance`，重建后立即执行首轮。改回 0 并重建可暂停删除。

清理过期会话、验证码、配额，30 天未修改的未完成草稿，以及没有有效会话的游客和临时演示账户及其报告、草稿、模拟订单和订阅。每轮最多处理 1000 个临时账户。退出后的临时数据可能在下一轮即被删除。注册用户的已完成报告、订单、会员与账户保留。迁移前的草稿从升级日起计时。
