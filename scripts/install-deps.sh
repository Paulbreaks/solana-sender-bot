#!/usr/bin/env sh
set -eu

compose_file="${1:-infra/docker/compose.dev.yml}"

# Install workspace dependencies into the shared volume used by api/web containers.
docker compose -f "$compose_file" run --rm --no-deps api sh -c "corepack enable && pnpm install --force --no-frozen-lockfile"
