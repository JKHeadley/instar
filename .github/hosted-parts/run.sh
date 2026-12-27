#!/usr/bin/env bash
# run.sh PART PARTS TOOLS: three kinds side by side on one machine, a fifth of the longer two after the unit tests,
# each with its own temp and tmux folder. Never stops at the first red: the whole picture is wanted.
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
# Is the last line of a job still in its dead tmux window, under this load? (Small Failures; at most 40 s, two parts only)
look() {
  sleep 60; cd /tmp || return
  local n; for n in "400 a plain" "100 b pause" "100 c held" "400 d piped" "400 e plain $RUNNER_TEMP/instar-ci-tmux-3.8a/bin/tmux"; do
    # shellcheck disable=SC2086
    python3 "$TOOLS/deadpane-text2.py" $n >> "$OUT/deadpane.txt" 2>&1 &
  done; wait
}
case $PART in 4|8) look & ;; esac
{ one unit vitest.config.ts 2; one integration-late vitest.integration.config.ts 1 & one e2e-late vitest.e2e.config.ts 1 & wait; } &
one integration vitest.integration.config.ts 1 & one e2e vitest.e2e.config.ts 1 &
wait
read -r _ u1 n1 s1 i1 w1 _ < /proc/stat
busy=$(( u1+n1+s1-u0-n0-s0 )) all=$(( u1+n1+s1+i1+w1-u0-n0-s0-i0-w0 ))
{ echo "processors $(nproc), $(grep -m1 'model name' /proc/cpuinfo | cut -d: -f2), $(free -g | awk '/Mem/{print $2}') GiB, busy $(( 100*busy/all ))%"; } | tee "$OUT/machine.txt"
cat "$OUT/ends.txt"; git status --porcelain | head -20 | tee "$OUT/dirty.txt"
[ "$(wc -l < "$OUT/ends.txt")" -eq 5 ] && awk '$2 != 0 { bad = 1 } END { exit bad }' "$OUT/ends.txt"
