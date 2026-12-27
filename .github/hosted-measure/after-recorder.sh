#!/usr/bin/env bash
# after-recorder.sh DIR OUT: is the record the same twice, and does the kernel see a read that the record does not name?
set -uo pipefail; cd "$1"; O=$2; a=$(ls -d "$O"/in-* | sed -n 1p) b=$(ls -d "$O"/in-* | sed -n 2p)
wc -lc "$a/inputs.jsonl" "$b/inputs.jsonl"
node scripts/compare-test-inputs.mjs --before "$a" --after "$b" --from HEAD --to HEAD --list > "$O/same-twice.txt" 2>&1; tail -12 "$O/same-twice.txt"
sudo apt-get install -y strace > /dev/null 2>&1; mkdir -p "$O/seen"
node -e 'const fs=require("fs");const l=fs.readFileSync(process.argv[1],"utf8").trim().split("\n").map(JSON.parse);console.error(JSON.stringify(l[0]).slice(0,600));for(const x of l){const f=x.test??x.file??x.name;if(f&&!(x.always??[]).length)console.log(f)}' "$a/inputs.jsonl" > "$O/quiet.txt" 2> "$O/first-line.txt"; cat "$O/first-line.txt"; echo "files without a reason to run always: $(wc -l < "$O/quiet.txt")"
i=0; grep '^tests/unit/' "$O/quiet.txt" | awk 'NR%4==1' | head -6 | while read -r f; do i=$((i+1))
  INSTAR_TEST_INPUTS="$O/seen/r$i" timeout 120 strace -f -qq -e trace=%file -s 400 -o "$O/seen/$i.trace" node node_modules/vitest/vitest.mjs run --config vitest.config.ts "$f" > "$O/seen/$i.log" 2>&1 < /dev/null
  grep -oE "\"$PWD/[^\"]+\"" "$O/seen/$i.trace" | tr -d '"' | sed "s#^$PWD/##" | grep -vE '^(node_modules|\.git)(/|$)' | sort -u > "$O/seen/$i.paths"; rm -f "$O/seen/$i.trace"
  echo "$i $f: $(wc -l < "$O/seen/$i.paths") paths seen by the kernel"
done
