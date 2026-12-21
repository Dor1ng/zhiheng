"""Build an isolated demo bundle from project sources. Run from the repo root."""
from pathlib import Path
import io
import hashlib
import tarfile

sources = [Path(s) for s in (
    ".dockerignore Dockerfile package.json package-lock.json health.ts "
    "next.config.mjs tsconfig.json deploy/init.sh deploy/cleanup.mjs "
    "deploy/nginx.conf deploy/review-start.sh deploy/review-env.py deploy/review-site.conf "
    "prisma/schema.prisma prisma/migrations/migration_lock.toml"
).split()]
sources += list(Path("prisma/migrations").glob("*/migration.sql"))
sources += [p for p in Path("app").rglob("*") if p.suffix in {".ts",".tsx",".css"}]
sources += [Path("public/goals.png")]
config = Path("compose.yaml").read_text(encoding="utf-8")
for old,new,n in [
    ("name: zhiheng\n","name: zhiheng-demo\n",1),
    ("zhiheng-web:local","zhiheng-review:dual",2),
    ("127.0.0.1:8080:80","127.0.0.1:8081:80",1),
    ("${ZHIHENG_DEMO:-1}",'"1"',1),
    ("${DEMO_EMAIL_LOGIN:-0}",'"1"',1),
]:
    if config.count(old)!=n:
        raise ValueError("Unexpected compose template: "+old)
    config=config.replace(old,new)
if "zhiheng_prod" in config or config.count("@db:5432/zhiheng\n")!=2:
    raise ValueError("Unexpected DB")
bundle=Path("../zhiheng-review-dual.tar.gz")
with tarfile.open(bundle,"w:gz") as out:
    for p in [*sources,Path("compose.yaml")]:
        data=config.encode() if p.name=="compose.yaml" else p.read_bytes()
        if p.suffix in {".sh",".py",".conf"}:
            data=data.replace(b"\r\n",b"\n")
        info=tarfile.TarInfo("review/"+p.as_posix())
        info.mode=0o644
        info.size=len(data)
        out.addfile(info,io.BytesIO(data))
print(hashlib.sha256(bundle.read_bytes()).hexdigest(),bundle.name)
