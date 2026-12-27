#!/usr/bin/env bash
# run.sh PART PARTS TOOLS: three kinds side by side on one machine, each with its own temp and tmux folder,
# as the test Mac does. Never stops at the first red: the whole picture is wanted.
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "only on a hosted machine"; exit 1; }
PART=$1 PARTS=$2 TOOLS=$3 OUT=$RUNNER_TEMP/out
mkdir -p "$OUT"; node "$TOOLS/plan.mjs" "$PARTS" "$PART" "$OUT" || exit 1
one() { # KIND CONFIG WORKERS
  local tmp tmux start rc; tmp=$(mktemp -d /tmp/hp-XXXXXX); tmux=$(mktemp -d /tmp/hx-XXXXXX); start=$(date +%s)
  mapfile -t files < "$OUT/$1.list"
  TMPDIR=$tmp TMUX_TMPDIR=$tmux INSTAR_TEST_WORKERS=$3 node_modules/.bin/vitest run --config "$2" --allowOnly=false \
    --reporter=json --outputFile="$OUT/$1.json" --reporter=basic "${files[@]}" > "$OUT/$1.log" 2>&1
  rc=$?
  echo "$1 $rc $(( $(date +%s) - start ))" >> "$OUT/ends.txt"
}
read -r _ u0 n0 s0 i0 w0 _ < /proc/stat
one unit vitest.config.ts 2 & one integration vitest.integration.config.ts 1 & one e2e vitest.e2e.config.ts 1 &
wait
read -r _ u1 n1 s1 i1 w1 _ < /proc/stat
busy=$(( u1+n1+s1-u0-n0-s0 )) all=$(( u1+n1+s1+i1+w1-u0-n0-s0-i0-w0 ))
{ echo "processors $(nproc), $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2), $(free -g | awk '/Mem/{print $2}') GiB, busy $(( 100*busy/all ))%"; } | tee "$OUT/machine.txt"
cat "$OUT/ends.txt"; git status --porcelain | head -20 | tee "$OUT/dirty.txt"
[ "$(wc -l < "$OUT/ends.txt")" -eq 3 ] && awk '$2 != 0 { bad = 1 } END { exit bad }' "$OUT/ends.txt"
