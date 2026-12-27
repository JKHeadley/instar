#!/usr/bin/env bash
# measure.sh NAME: one measurement on one hosted machine. Reads plans/NAME.json, puts each arm's commit into its own folder.
set -euo pipefail
[ "${GITHUB_ACTIONS:-}" = true ] || { echo "only on a hosted machine"; exit 1; }
N=$1 T=$RUNNER_TEMP/tools OUT=$RUNNER_TEMP/out; mkdir -p "$OUT"; cp "$T/plans/$N.json" "$OUT/plan.json"
first=
for a in $(jq -r '.arms|keys[]' "$T/plans/$N.json"); do
  c=$(jq -r ".arms[\"$a\"].commit" "$T/plans/$N.json") d=$RUNNER_TEMP/w-${c:0:12}
  jq ".arms[\"$a\"].dir=\"$d\"" "$OUT/plan.json" > "$OUT/p" && mv "$OUT/p" "$OUT/plan.json"
  [ -d "$d" ] && continue
  git worktree add -q --detach "$d" "$c"; cd "$d"
  if [ -z "$first" ]; then ONNXRUNTIME_NODE_INSTALL=skip npm ci > "$OUT/install.log" 2>&1; first=$d; else cp -a "$first/node_modules" .; fi
  npm run build > "$OUT/build-$a.log" 2>&1; cd - > /dev/null
done
export TMPDIR=$(mktemp -d /tmp/mXXXX) TMUX_TMPDIR=$(mktemp -d /tmp/xXXXX) MEASURE_OUT=$OUT
perl -pi -e "s#\@OUT\@#$OUT#g" "$OUT/plan.json"
echo "machine $(getconf _NPROCESSORS_ONLN) processors, $(uname -sm), load at rest $(uptime)" | tee "$OUT/machine.txt"
python3 "$T/bench.py" "$OUT/plan.json" "$OUT/runs" "$(jq -r .minutes "$OUT/plan.json")" | tee "$OUT/table.txt"
[ ! -f "$T/after-$N.sh" ] || bash "$T/after-$N.sh" "$first" "$OUT" 2>&1 | tee "$OUT/after.txt"
