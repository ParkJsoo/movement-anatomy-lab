#!/usr/bin/env bash
set -euo pipefail
umask 077

case "$1" in
  e2e) command=(npm run test:e2e --) ;;
  anatomy) command=(npm run test:anatomy -- --shard="$2") ;;
  *) exit 1 ;;
esac

.venv/bin/python -m uvicorn services.api.app:app --host 127.0.0.1 --port 8001 \
  --no-access-log --no-proxy-headers > "$RUNNER_TEMP/anatomy-api.log" 2>&1 &
api_pid=$!
(
  cd apps/web
  exec ./node_modules/.bin/vite --host 127.0.0.1 --port 5173 --strictPort
) > "$RUNNER_TEMP/anatomy-web.log" 2>&1 &
web_pid=$!
trap 'kill "$api_pid" "$web_pid" 2>/dev/null || true' EXIT

for attempt in {1..30}; do
  kill -0 "$api_pid" "$web_pid"
  if curl -fs http://127.0.0.1:8001/health >/dev/null && curl -fs http://127.0.0.1:5173 >/dev/null; then
    cd apps/web
    # Vite must not reload the page when Playwright writes trace resources.
    "${command[@]}" --output="$RUNNER_TEMP/playwright-results"
    exit 0
  fi
  sleep 1
done
echo "로컬 서버 준비 시간 초과" >&2
exit 1
