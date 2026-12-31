#!/usr/bin/env bash
# run-pair.sh CASE.json: every row of one change on one hosted machine: its joined commit, a build, its listed files.
# A row is judged by who reads the result, never by this script: red rows are meant to be red.
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "only on a hosted machine"; exit 1; }
CASE=$1 OUT=$RUNNER_TEMP/out; mkdir -p "$OUT"; lock=
n=$(jq '.rows|length' "$CASE")
one() { # KIND CONFIG WORKERS, in the folder $D of the row
  grep "^tests/$1/" "$D/files.txt" > "$D/$1.list" || return 0
  local tmp tmux f; tmp=$(mktemp -d /tmp/hp-XXXXXX); tmux=$(mktemp -d /tmp/hx-XXXXXX); mapfile -t f < "$D/$1.list"
  TMPDIR=$tmp TMUX_TMPDIR=$tmux INSTAR_TEST_WORKERS=$3 timeout 1200 node_modules/.bin/vitest run --config "$2" --allowOnly=false \
    --reporter=json --outputFile="$D/$1.json" --reporter=basic "${f[@]}" > "$D/$1.log" 2>&1
  echo "$1 $?" >> "$D/ends.txt"
}
for ((i=0;i<n;i++)); do
  L=$(jq -r ".rows[$i].label" "$CASE") H=$(jq -r ".rows[$i].head" "$CASE") B=$(jq -r ".rows[$i].base" "$CASE")
  D=$OUT/$L; mkdir -p "$D"; t0=$(date +%s)
  git checkout -q --force --detach "$H" && [ "$(git rev-parse 'HEAD^')" = "$B" ] || { echo "NO RESULT: commit or base wrong" | tee "$D/verdict.txt"; continue; }
  git branch -f main "$B"; git update-ref refs/remotes/origin/main "$B"
  # S2154: a head that carries this shell is installed with it, as the verify run does; without the program it loads nothing from outside for the tunnel
  sh=$PWD/scripts/install-without-tunnel.sh; [ -x "$sh" ] && export npm_config_script_shell=$sh || { unset npm_config_script_shell; sh=; }
  x=$(git rev-parse HEAD:package-lock.json)$sh
  if [ "$x" != "$lock" ]; then
    ONNXRUNTIME_NODE_INSTALL=skip npm ci > "$D/install.log" 2>&1 || { echo "NO RESULT: install failed" | tee "$D/verdict.txt"; continue; }
    lock=$x
    [ -e node_modules/cloudflared/bin/cloudflared ] && echo 'tunnel program: there' > "$OUT/tunnel.txt" || echo 'tunnel program: not there' > "$OUT/tunnel.txt"
    { uname -s; echo "install shell: ${npm_config_script_shell:-the ordinary one}"; node -e "const D=require('better-sqlite3');console.log('better-sqlite3 loads and answers',new D(':memory:').prepare('select 41+1 as x').get().x)"; node_modules/.bin/esbuild --version | sed 's/^/esbuild answers /'; } >> "$OUT/tunnel.txt" 2>&1
  fi
  cp "$OUT/tunnel.txt" "$D/tunnel.txt"
  rm -rf dist
  npm run build > "$D/build.log" 2>&1 || { echo "NO RESULT: build failed" | tee "$D/verdict.txt"; continue; }
  # Operations c4ac7140: tests of the package threadline-mcp skip themselves unless it has its own dependencies; installed as its release workflow does it.
  if jq -r ".rows[$i].files[]" "$CASE" | grep -q '^tests/e2e/threadline/threadline-mcp-'; then
    (cd packages/threadline-mcp && npm ci --no-audit --no-fund --ignore-scripts && npm run build) > "$D/package.log" 2>&1 || { echo "NO RESULT: package threadline-mcp not built" | tee "$D/verdict.txt"; continue; }
  fi
  t1=$(date +%s); jq -r ".rows[$i].files[]" "$CASE" > "$D/files.txt"
  export AUDIT_CHANGE_KIND=pull_request AUDIT_CHANGE_BASE_SHA=$B AUDIT_CHANGE_HEAD_SHA=$H
  one unit vitest.config.ts 2 & one integration vitest.integration.config.ts 1 & one e2e vitest.e2e.config.ts 1 &
  wait
  echo "ran; prepared $((t1-t0)) s, tests $(( $(date +%s)-t1 )) s" | tee "$D/verdict.txt"; cat "$D/ends.txt"
done
echo "machine $(nproc) processors" > "$OUT/machine.txt"
