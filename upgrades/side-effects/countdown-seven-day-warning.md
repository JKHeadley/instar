# Side-Effects Review — The standards countdown check warns a week before a countdown expires

**Version / slug:** `countdown-seven-day-warning`
**Date:** `2026-12-11`
**Author:** `echo`
**Second-pass reviewer:** `pending independent review`
**Change class:** `Change class: correction — corrects: the standards countdown check gave no warning before a countdown expired and started failing every commit — surface: scripts/lint-documented-only-countdown.mjs, scripts/lib/countdown-due-soon.mjs`

This is a Tier 1 change, warning only, and reversible.

## Summary of the change

A new helper `dueWithin(items, today, days = 7)` returns countdowns dated from today through today plus seven days, and `dueSoonLine` turns them into one plain line. The countdown check computes `dueSoon` over article and sub-obligation countdowns, adds it to the JSON report, and prints the line on stdout (not in JSON mode). Nothing else in the check changes.

## Decision-point inventory

- No decision point changes: the failure conditions and the exit code are untouched.

## 1. Over-block

None. The warning never fails the check.

## 2. Under-block

None added. An expired countdown fails exactly as before; the warning covers only dates still open.

## 3. Level-of-abstraction fit

The warning sits in the check that fails, so every committer on every machine sees it at the same place the failure would appear. The daily notice to the Chief of Staff already exists outside this repository (Echo's standards-countdown-watch job), and its window was widened from five to seven days in the same step.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No: the change adds a signal (a warning line) and no authority.

## 4b. Judgment-point check

None added.

## 5. Interactions

The lint chain in package.json runs this check; the extra stdout line does not change its result. The JSON report gains one field; its existing fields are unchanged.

## 6. External surfaces

None.

## 7. Multi-machine posture

Identical on every machine; the dates are compared in UTC as before.

## 8. Rollback cost

Revert the commit.

## Conclusion

A week's warning in the check itself, with when it fails left exactly as it was.

## Screen

Screened on the Mini by echo-studio-turns: run-557 on tree 4027474f093ed130589dd7562c7129cc4941ddf3 (base 89f84bf4), 138 files including tests/unit/countdown-due-soon.test.ts and tests/unit/lint-chain-completeness.test.ts: 'VERDICT: GREEN-FOCUSED: only the selected files ran and passed. NOT RUN here, owed to the full: none; real-Chrome 0.' tsc 0, lint 0.

## Second-pass review

**Reviewer:** echo-scaling-the-test-line (echo-scaling-the-test-line, a peer session, not the author's subagent). CONCUR, message 9d28bfd4-a9d4-4f0c-a1d2-944a8dd12d0a, harm-only, one round: "CONCUR on car 43 tree 4027474f. The warning helper includes today and the seventh day, filters expired/unparseable dates, and sorts valid ISO dates; the check only adds dueSoon/report output and a stdout warning, while the existing failure array and exit(1) path are unchanged. The real-check test parses stdout from both successful exec and err.stdout from a failing exec, so it can validate JSON on either day. I found no harm."
