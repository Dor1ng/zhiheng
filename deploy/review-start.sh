#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
[[ "$(pwd -P)" == /home/ubuntu/zhiheng-demo/review && -f .env ]] || exit 1
compose() {
  sudo docker compose -p zhiheng-demo -f compose.yaml --env-file .env "$@"
}
chmod 600 .env
chmod 644 deploy/init.sh deploy/nginx.conf
compose config -q
compose build web
compose up -d --no-build --wait --wait-timeout 180
compose exec -T proxy nginx -t
compose ps
curl -fsS http://127.0.0.1:8081/api/session | python3 -c '
import sys,json
state=json.load(sys.stdin)
if not all(state.get(key) is True for key in ["demo","emailLogin","simulation"]):
    raise SystemExit("FAIL: check demo flags")
print("PASS: demo + email + simulation on 127.0.0.1:8081")
'
curl -fsS http://127.0.0.1:8080/api/session | python3 -c '
import sys,json
state=json.load(sys.stdin)
if state.get("demo") is not False or state.get("simulation") is not False:
    raise SystemExit("Check production mode")
print("PASS: production unchanged on 127.0.0.1:8080")
'
