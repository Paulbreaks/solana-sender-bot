#!/usr/bin/env bash
set -euo pipefail

ROOT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT_DIR"

current_name="$(node -p "require('./package.json').name" 2>/dev/null || echo "usdtx")"
new_name="${1:-$current_name}"

if [[ ! "$new_name" =~ ^[a-z][a-z0-9_-]*$ ]]; then
  echo "Invalid project name: '$new_name'"
  echo "Use: lowercase letters, numbers, '_' or '-', and start with a letter."
  exit 1
fi

port_in_use() {
  local p="$1"
  if command -v lsof >/dev/null 2>&1; then
    lsof -nP -iTCP:"$p" -sTCP:LISTEN >/dev/null 2>&1
    return $?
  fi
  return 1
}

random_port() {
  local min=20000
  local max=59000
  local p
  while :; do
    p=$((RANDOM % (max - min + 1) + min))
    if [[ " ${USED_PORTS[*]-} " != *" $p "* ]] && ! port_in_use "$p"; then
      USED_PORTS+=("$p")
      echo "$p"
      return 0
    fi
  done
}

set_env_key() {
  local file="$1"
  local key="$2"
  local value="$3"

  KEY="$key" VALUE="$value" perl -0pi -e '
    my $k = $ENV{KEY};
    my $v = $ENV{VALUE};
    if ($_ =~ /^\Q$k\E=/m) {
      s/^\Q$k\E=.*/$k=$v/m;
    } else {
      $_ .= "\n" unless /\n\z/;
      $_ .= "$k=$v\n";
    }
  ' "$file"
}

replace_token() {
  local file="$1"
  local from="$2"
  local to="$3"
  FROM="$from" TO="$to" perl -0pi -e '
    my $from = quotemeta($ENV{FROM});
    my $to = $ENV{TO};
    s/$from/$to/g;
  ' "$file"
}

USED_PORTS=()
mysql_port="$(random_port)"
api_port="$(random_port)"
web_port="$(random_port)"
pma_port="$(random_port)"

env_files=(".env" ".env.example")
for env_file in "${env_files[@]}"; do
  set_env_key "$env_file" "PROJECT_NAME" "$new_name"
  set_env_key "$env_file" "MYSQL_EXTERNAL_PORT" "$mysql_port"
  set_env_key "$env_file" "API_PORT" "$api_port"
  set_env_key "$env_file" "WEB_PORT" "$web_port"
  set_env_key "$env_file" "PHPMYADMIN_PORT" "$pma_port"
  set_env_key "$env_file" "PORT" "$api_port"
  set_env_key "$env_file" "MYSQL_DATABASE" "$new_name"
  set_env_key "$env_file" "MYSQL_USER" "$new_name"
  set_env_key "$env_file" "MYSQL_PASSWORD" "$new_name"
  set_env_key "$env_file" "MYSQL_ROOT_PASSWORD" "${new_name}_root"
  set_env_key "$env_file" "PHPMYADMIN_ALLOW_NO_PASSWORD" "false"
  set_env_key "$env_file" "DATABASE_URL" "\"mysql://${new_name}:${new_name}@mysql:3306/${new_name}\""
  set_env_key "$env_file" "SHADOW_DATABASE_URL" "\"mysql://root:${new_name}_root@mysql:3306/${new_name}_shadow\""
done

files_to_replace=(
  "package.json"
  "apps/api/package.json"
  "apps/web/package.json"
  "packages/config/package.json"
  "packages/shared/package.json"
  "packages/ton-sdk/package.json"
  "packages/sol-sdk/package.json"
  "apps/api/src/config/env.ts"
  "apps/web/src/App.tsx"
  "apps/web/index.html"
  "infra/docker/compose.dev.yml"
  "infra/docker/mysql/init.sql"
  "docs/README.md"
  "docs/CLI.md"
)

for file in "${files_to_replace[@]}"; do
  replace_token "$file" "$current_name" "$new_name"
done

if [[ -f "${current_name}.code-workspace" ]]; then
  replace_token "${current_name}.code-workspace" "$current_name" "$new_name"
  if [[ "$current_name" != "$new_name" ]]; then
    mv "${current_name}.code-workspace" "${new_name}.code-workspace"
  fi
fi

echo "Template initialized"
echo "Project name: $current_name -> $new_name"
echo "Ports: mysql=$mysql_port api=$api_port web=$web_port phpmyadmin=$pma_port"
