#!/usr/bin/env bash
# after-mac.sh DIR OUT: which files that need no fixed run on Linux need none on a Mac either, and is the record the same twice?
set -uo pipefail; cd "$1"; O=$2; a=$(ls -d "$O"/in-* | sed -n 1p) b=$(ls -d "$O"/in-* | sed -n 2p)
sw_vers; wc -lc "$a/inputs.jsonl" "$b/inputs.jsonl"
node scripts/compare-test-inputs.mjs --before "$a" --after "$b" --from HEAD --to HEAD --list > "$O/same-twice.txt" 2>&1; tail -12 "$O/same-twice.txt"
node -e 'for(const l of require("fs").readFileSync(process.argv[1],"utf8").trim().split("\n")){const x=JSON.parse(l);console.log((x.always.length?"always run: "+x.always.join(","):"can be kept")+" | "+x.file)}' "$a/inputs.jsonl" | sort
