#!/usr/bin/env sh
set -eu

READY_FILE="/app/node_modules/.deps-ready"
HASH_FILE="/app/node_modules/.deps-hash"
LOCK_DIR="/app/node_modules/.installing"

hash_inputs() {
  if [ ! -f /app/pnpm-lock.yaml ]; then
    echo "no-lockfile"
    return
  fi
  sha256sum \
    /app/pnpm-lock.yaml \
    /app/package.json \
    /app/apps/api/package.json \
    /app/apps/web/package.json \
    /app/packages/shared/package.json \
    /app/packages/ton-sdk/package.json \
    /app/packages/config/package.json \
    2>/dev/null \
    | sha256sum \
    | awk '{print $1}'
}

CURRENT_HASH="$(hash_inputs)"

if [ -f "$READY_FILE" ] && [ -f "$HASH_FILE" ] && [ "$(cat "$HASH_FILE")" = "$CURRENT_HASH" ]; then
  exit 0
fi

if mkdir "$LOCK_DIR" 2>/dev/null; then
  trap 'rmdir "$LOCK_DIR" 2>/dev/null || true' EXIT
  corepack enable
  CI=true pnpm install --force --no-frozen-lockfile
  echo "$CURRENT_HASH" > "$HASH_FILE"
  touch "$READY_FILE"
else
  i=0
  while [ ! -f "$READY_FILE" ]; do
    i=$((i + 1))
    if [ "$i" -gt 300 ]; then
      echo "Timed out waiting for dependencies" >&2
      exit 1
    fi
    sleep 1
  done
fi
