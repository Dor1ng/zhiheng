"""Create configuration in a fresh review release, never edit the live stack."""
import os
from pathlib import Path
from secrets import token_hex

root = Path(__file__).resolve().parents[1]
if root != Path("/home/ubuntu/zhiheng-demo/review"):
    raise SystemExit("请在 /home/ubuntu/zhiheng-demo/review 下执行")
source = Path("/home/ubuntu/zhiheng-server/.env")
keys = {"SMTP_HOST", "SMTP_PORT", "SMTP_USER", "SMTP_FROM", "SMTP_PASS"}
mail = {}
for line in source.read_text().splitlines():
    name, _, value = line.partition("=")
    if name in keys and value.strip():
        mail[name] = value
if keys != mail.keys():
    raise SystemExit("正式站缺少 SMTP 参数，请检查，不要发送 .env 内容")
config = dict(mail, OTP_SECRET=token_hex(32), DB_ADMIN_PASSWORD=token_hex(32),
              DB_PASSWORD=token_hex(32), CLEANUP_APPLY="0")
os.umask(0o077)
with (root / ".env").open("x") as out:
    for name, value in config.items():
        print(name + "=" + value, file=out)
print("PASS: review credentials created")
