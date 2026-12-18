#!/bin/sh
# Recovery if Workers Builds is unavailable. Never change live traffic.
set -eu
cd "$(git rev-parse --show-toplevel)"
test "$(git remote get-url origin)" = "https://0bf56deb1ff5e3c69b08fcf0d83d6d2a.artifacts.cloudflare.net/git/localalike/localalike-planner.git"
test "$(git branch --show-current)" = main
check_source() {
  git fetch origin main
  test "$(git rev-parse HEAD)" = "$(git rev-parse FETCH_HEAD)"
  test -z "$(git status --porcelain)"
}
check_source
npm run check:cloudflare
check_source
w=node_modules/.bin/wrangler
"$w" whoami 2>&1 | grep -Fq 'associated with the email bass@localalike.com.'
exec "$w" versions upload --config cloudflare/wrangler.web.jsonc --keep-vars --upload-source-maps=false --message "Planner $(git rev-parse HEAD)"
