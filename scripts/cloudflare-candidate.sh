#!/bin/sh
# Upload a candidate built from GitHub main. Never change live traffic.
set -eu
cd "$(git rev-parse --show-toplevel)"
test "$(git remote get-url origin)" = "https://github.com/Bass-LocalAlike/localalike-planner.git"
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
