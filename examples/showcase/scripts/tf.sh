#!/usr/bin/env bash
# Runs Terraform for a stack with the right remote state settings from site.config.json.
#
#   pnpm tf shared plan
#   pnpm tf site dev plan
#   pnpm tf site prod apply
#
# Needs AWS credentials and CLOUDFLARE_API_TOKEN in the environment.
set -euo pipefail
cd "$(dirname "$0")/.."

stack="${1:?usage: tf.sh <shared|site> [env] <terraform command...>}"
shift
config=site.config.json
slug=$(node -p "require('./$config').slug")
bucket=$(node -p "require('./$config').aws.stateBucket")
region=$(node -p "require('./$config').aws.region")

case "$stack" in
  shared)
    key="$slug/shared.tfstate"
    vars=()
    ;;
  site)
    env="${1:?usage: tf.sh site <env> <terraform command...>}"
    shift
    key="$slug/$env/site.tfstate"
    vars=(-var "environment=$env")
    ;;
  *)
    echo "Unknown stack: $stack (use shared or site)" >&2
    exit 1
    ;;
esac

dir="infra/$stack"
terraform -chdir="$dir" init -reconfigure -input=false \
  -backend-config="bucket=$bucket" -backend-config="key=$key" -backend-config="region=$region" >/dev/null

cmd="${1:-plan}"
shift || true
case "$cmd" in
  plan | apply | destroy | import | refresh) terraform -chdir="$dir" "$cmd" "${vars[@]}" "$@" ;;
  *) terraform -chdir="$dir" "$cmd" "$@" ;;
esac
