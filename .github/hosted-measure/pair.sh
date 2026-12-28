#!/usr/bin/env bash
# pair.sh PART PARTS TOOLS: this machine's share of ALL test files, once without and once with the recorder, one after the other.
# Odd parts begin without it, even parts with it. PARTS 0 = the files that need a Mac (home.txt). Ends green when both ways gave the
# same result for every case, whatever that result was; a case that differs is run again three times each way, to tell chance from cause.
set -uo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "only on a hosted machine"; exit 1; }
PART=$1 PARTS=$2 TOOLS=$3 OUT=$RUNNER_TEMP/out REC=$RUNNER_TEMP/rec
mkdir -p "$OUT/lists" "$REC"
if [ "$PARTS" = 0 ]; then for k in unit integration e2e; do grep "^tests/$k/" "$TOOLS/home.txt" > "$OUT/lists/$k.list"; done; else node "$TOOLS/plan.mjs" "$PARTS" "$PART" "$OUT/lists" || exit 1; fi
one() { # ARM KIND CONFIG WORKERS
  local tmp tmux start rc l f=(); tmp=$(mktemp -d /tmp/hp-XXXXXX); tmux=$(mktemp -d /tmp/hx-XXXXXX); start=$(date +%s)
  while IFS= read -r l; do [ -n "$l" ] && f+=("$l"); done < "$OUT/lists/$2.list"; [ ${#f[@]} -gt 0 ] || return 0
  TMPDIR=$tmp TMUX_TMPDIR=$tmux INSTAR_TEST_WORKERS=$4 node_modules/.bin/vitest run --config "$3" --allowOnly=false \
    --reporter=json --outputFile="$OUT/$1/$2.json" --reporter=basic "${f[@]}" > "$OUT/$1/$2.log" 2>&1 < /dev/null
  rc=$?; echo "$2 $rc $(( $(date +%s) - start ))" >> "$OUT/$1/ends.txt"
}
arm() ( # ARM: a shell of its own, so that `times` counts this arm alone
  mkdir -p "$OUT/$1"; unset INSTAR_TEST_INPUTS; [ "$1" = off ] || export INSTAR_TEST_INPUTS=$REC
  one "$1" unit vitest.config.ts 2 & one "$1" integration vitest.integration.config.ts 1 & one "$1" e2e vitest.e2e.config.ts 1 & wait
  times > "$OUT/$1/times.txt"; git status --porcelain | head -20 > "$OUT/$1/dirty.txt"
)
if [ $((PART % 2)) = 1 ]; then arm off; arm on; else arm on; arm off; fi
cp -R "$REC" "$OUT/inputs"
node "$TOOLS/same.mjs" "$OUT" > "$OUT/differs.txt"; rc=$?; cat "$OUT/differs.txt"; tail -n 1 "$OUT"/o*/times.txt
grep '^FILE ' "$OUT/differs.txt" | cut -d' ' -f2 | sort -u | head -12 | while IFS= read -r f; do
  k=$(echo "$f" | cut -d/ -f2); c=vitest.$k.config.ts; [ -f "$c" ] || c=vitest.config.ts
  for i in 1 2 3; do for a in off on; do
    t=$(mktemp -d /tmp/hp-XXXXXX); if [ $a = off ]; then unset INSTAR_TEST_INPUTS; else export INSTAR_TEST_INPUTS=$RUNNER_TEMP/rec2; mkdir -p "$RUNNER_TEMP/rec2"; fi
    TMPDIR=$t TMUX_TMPDIR=$t INSTAR_TEST_WORKERS=1 node_modules/.bin/vitest run --config "$c" --allowOnly=false --reporter=basic "$f" > "$OUT/again.log" 2>&1 < /dev/null
    echo "AGAIN $a $i ends $? $f"; cat "$OUT/again.log" >> "$OUT/again-$a.log"
  done; done
done | tee "$OUT/again.txt"
{ getconf _NPROCESSORS_ONLN; uname -sm; [ "$(uname)" != Darwin ] || sw_vers; } | tee "$OUT/machine.txt"
exit $rc
