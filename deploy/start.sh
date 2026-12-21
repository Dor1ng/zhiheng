#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
umask 077
if [[ ! -e .env ]]; then
  dbpw=$(openssl rand -hex 32)
  adminpw=$(openssl rand -hex 32)
  (set -C; printf 'DB_PASSWORD=%s\nDB_ADMIN_PASSWORD=%s\n' "$dbpw" "$adminpw" > .env)
fi
chmod 600 .env
sudo docker compose config -q
sudo docker compose build web
sudo docker compose up -d --no-build --wait --wait-timeout 180
sudo docker compose exec -T proxy nginx -t
sudo docker compose exec -T proxy nginx -s reload
sudo docker compose ps
curl --retry 5 --retry-connrefused -fsS http://127.0.0.1:8080/api/session | grep -Eq '"demo":(true|false)'
echo 'PASS: Zhiheng ready on 127.0.0.1:8080'
