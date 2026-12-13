# Side-Effects Review — a failure-log record for every landed fix

**Version / slug:** `landed-fix-records`
**Date:** `2026-12-12`
**Author:** `Gap Fixes Go Live (echo), built by one helper`
**Second-pass reviewer:** One Decision Card (non-author), CONCUR, harm found: none (read 12 Dec 2026 03:03-03:10 PT, tree 000a1779)

**Change class:** capability — ladder: not applicable: a record writer that is on wherever the failure log is already on, reads git history only, opens resolved records only, and closes an open CI refusal record only after a later passing run of the same check on the same pull request (never on main), with monitoring.failureLearning.sources.landedFix false as its off switch

## Summary of the change

The failure log is the first place a "have we seen this before?" lookup should read, and it held almost nothing a lookup could match: its rows were CI failures with no problem words and no cause. This change adds a small scan that writes one resolved failure-log record for every fix that lands on main, from text the fix already shipped. Nobody types anything new.

- `src/monitoring/LandedFixRecorder.ts` (new): modelled on RevertDetector. On the same six-hour cadence it reads the recent commits of the fetched main line (falling back to the checked-out branch) with read-only git through SafeGitExecutor (`log`, `show`). A commit is a fix when a side-effects file it added or edited carries `Change class: correction`, or when its own message carries a `Change class:` / `Change-Class:` line that starts with `correction`. For each fix it opens one FailureLedger record: source `bugfix-commit`, filed by `source:landed-fix`, severity low, status resolved, attribution inferred with confidence 0, no cause commit, the pull request number set. The summary is the plain problem words (the `Searched:` line of the `## Seen before` section, else the observed text of the correction line). The body is four labelled lines, `problem:`, `cause:`, `fix:`, `change:`, then `earlier:` when the fix named older records.
- `src/monitoring/FailureLedger.ts`: `open()` accepts an optional caller-supplied `dedupeKey`. Without it the key is derived from the cause commit, and a record with no cause commit would fold into one `bugfix-commit:null:unknown` row. The recorder passes `bugfix-commit:<commit>` or `bugfix-commit:<commit>:<slug>`. The HTTP route does not pass the option, so it is not reachable from outside.
- `src/server/AgentServer.ts`: the recorder is constructed next to RevertDetector when the failure ledger exists and `sources.landedFix` is not false, started after listen and stopped on shutdown.
- `src/core/types.ts`: the `sources.landedFix` switch is documented.
- `src/monitoring/CiFailurePoller.ts` (follow-up pass): a check refusal now closes itself. The poller filed every red check run as an open failure and never closed it, and 54 of the log's 86 records were a check correctly refusing a pull request that a later run passed. On each poll, before filing, the poller now looks at its open `ci` records: when a later pull-request run of the same check on the same pull request concluded success, the record moves to resolved and its detail gains "passed on a later run <short sha>". The pull request is the one GitHub reports for each commit (`commits/<sha>/pulls`), read through the poller's existing `gh` path. New records also keep the run's trigger (`[pull_request]`, `[push]`) at the end of the internal detail line. `FailureLedger.update()` accepts `detail` so the note is written in the same versioned write as the status.
- `src/data/awareness/landed-fix-records.md` tells every agent the records exist and how to read them.

Two things differ from the build brief, both because of what main really holds. First, a squash commit on main does not carry a `Change class: correction` line in its message: the message carries `Change-Class:` trailers (often `none` for a promoted group), and the class line itself lives in the side-effects file the commit adds. So the recorder reads the side-effects file first and the message second. Second, one commit can land more than one fix (one side-effects file each), so the record is one per fix, not one per commit.

## Seen before

Searched: record which merged fix closed a failure | landed fix record for failure ledger | failure log row closed by the fix that landed (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-12-12 ruling the Chief ruling log (PROMISES TO JUSTIN: reader = 60 lines (29 not delivered, 22 unclear, 9 delivered another …); 2026-11-30 open PR #2915 ([HOLD: Identity needs home-dotenv paid-API evidence before merge] fix(spec-review): gemin…); 2026-06-05 memory run_24h_apprenticeship_blankfill_arc.md (2026-06-05 24h apprenticeship run (a topic): 19 merges, 3 recorded a session cycles, the …); 2026-11-21 chat a conversation (Update at 10 am. The updater fix passed its full test run with no failures and was held b…)
Differs: none of the four hits records a landed fix against a failure-log row: they are a promise-tracking ruling, a spec-review model change, an apprenticeship run note and an updater status message. The nearest earlier design is RevertDetector, which this change is modelled on (see the summary); it detects reverts and does not close failure rows. No earlier landed-fix recorder was found.

## Decision-point inventory

- "Is this commit a fix?": a text match on the class line the merge gate already parses. A capability or a no-behaviour-change commit leaves nothing.
- "Has this fix a record already?": a lookup by the dedupe key. An existing record is never written again.
- "Did a later run of this check pass on this pull request?": an exact match on check name, branch and pull-request number, with a run id that is not older than the refused run. It closes a record; it blocks nothing.
- Nothing is blocked, delayed or sent by any of them.

## 1. Over-block

Nothing is refused. The wrong-close risk of the self-closing pass is a real failure marked resolved. It is held by four limits: a record on main or master is skipped, a record filed from a push run is skipped, a commit that is some pull request's merge commit (so it is on main) is skipped, and the passing run must be a pull-request run on a pull request GitHub also reports for the refused commit. A flaky check that passes on a re-run of the same commit is closed too, which matches the poller's existing rule of not filing a failure a re-run recovered. One record covers every failed check of one category on one commit and carries the first check's name, so it closes when that named check passes.

A fix whose text holds no problem words (no `Searched:` line, no observed text and no surface) gets no record, and that is logged once per server run.

## 2. Under-block

- A fix that lands with neither a side-effects file nor a correction line in its message leaves no record.
- A pass looks at the newest 150 commits and writes at most 40 records. More than 150 commits landing inside one six-hour interval would push the oldest out unread. At the current target of about a hundred merges a day that leaves a wide margin.
- Fixes that landed before the newest 150 commits at first start are not back-filled.
- The record is only as good as the fix's own text. A vague correction line gives a vague record.
- A refusal stays open when its pass cannot be proven: the record has no branch, its text was changed by the secret scrub, the commit was force-pushed away so GitHub reports no pull request for it, or the pass is older than the newest 50 runs on that branch.
- The closing pass spends at most 60 extra `gh` calls a poll and carries on from where it stopped on the next one, so the 54 existing refusals close over a few polls, not at once.
- Anyone who can land a commit can choose a record's words. The words are capped at 300 characters a field, passed through the removal rules below, and the record is resolved, inferred and outside every pattern count, so the worst case is a misleading row in a lookup.

## 3. Level-of-abstraction fit

It is an ingestion source of the failure-learning loop, beside the CI poller and RevertDetector, and uses the ledger's own `open()`. The `bugfix-commit` source was already in the ledger's source list and unused. No new store, route or job.

## 4. Signal vs authority compliance

Signal only. It writes records that people and lookups read. It holds no authority: it blocks nothing, closes nothing that is not its own, and no gate reads its records.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. The one decision, whether a commit is a fix, reads a declared field with three allowed values.

## 5. Interactions

- Failure analysis (`GET /failures/analysis`): `total`, `noFeatureLink`, the `unknown` category count and `unknownToolchainByAuthor['source:landed-fix']` rise by one per record. Toolchain blame counts only verified, automatic records, so it does not change. The pattern analyzer skips resolved and inferred records, so no insight can form from these.
- The failure list on the dashboard's Process Health tab shows the new rows, marked resolved.
- The CI poller closes only records that are source `ci` and status open, re-read immediately before the write. It cannot touch a landed-fix or revert record, and the landed-fix recorder cannot touch a `ci` record. A stale version loses and is retried at most three times, the way RevertDetector closes.
- Open `ci` counts in the failure analysis and on the Process Health tab fall as refusals close. The pattern analyzer skips resolved records, so refusals stop feeding insights.
- A closed refusal whose commit fails again is counted on its existing record (same key), as before; the status is not reopened by the poller.
- GitHub load: per poll, up to 60 more read-only calls (one branch-scoped run list per record with no pass in the window, one or two pull-request reads per close). Only on the lease holder, awaited, failing open per record.
- RevertDetector lists only `revert` records and matches on a cause commit, which these records never have, so it neither closes nor duplicates them.
- The existing records are otherwise untouched. Closing the existing refusals on the next polls is the intended correction. The recorder calls `open()` only for a key with no record, and its one `update()` is the flip of the record it just opened from open to resolved. That update refuses any record not filed by `source:landed-fix`.
- Each written record adds one line to the `monitoring.failureLearning` evidence log, as every ledger write does.
- Git load: one `log` per pass, then one `show --name-only` per commit not yet looked at in this server run, plus one `show` per side-effects file of a fix. All awaited, never the blocking form.

## 6. External surfaces

- `GET /failures` returns the new records (`source=bugfix-commit` filters to them).
- One new awareness entry in the agent instruction document.
- One new optional config key, `monitoring.failureLearning.sources.landedFix`. No default is written, absent means on, so existing agents need no migration.
- Privacy: every input already ships in the public repository. Each field is still passed through the same removal rules the seen-before lookup uses for public text: emails, home paths and agent state paths (the file name is kept), channel and message ids, topic numbers, long digit runs, session names, hex message ids with the role word before them, and token-shaped strings.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no dashboard file, approval page or form is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen a person sees is touched. The Process Health tab is unchanged and lists these rows as it lists any failure record.

## 7. Multi-machine posture (Cross-Machine Coherence)

The self-closing pass runs inside the CI poller, which already runs only on the lease holder, so the fleet asks GitHub once and one machine's ledger is corrected; that is the same machine that filed the records.

The recorder is machine-local by design, as the failure ledger is: each machine that has the failure log on reads its own checkout and writes its own copy of the record, keyed on the commit, so the same fix has the same key everywhere and never doubles on one machine. Nothing is replicated and no lease is consulted, the same as RevertDetector. A machine whose checkout has not fetched main writes nothing new until it does.

**Status surfaces:** none added or changed.

## 8. Rollback cost

Set `monitoring.failureLearning.sources.landedFix` to false and restart, or revert the one commit. Records already written stay, are resolved, and can be listed by `filedBy: source:landed-fix`. The self-closing pass has no switch of its own: `sources.ci` false stops the whole poller, and a revert stops the closing. Records it closed stay resolved and are found by the "passed on a later run" note in their detail. The `dedupeKey` option on `open()` is additive and unused by anything else.

## Conclusion

A read-only scan that turns the failure log from a list nothing matches into the first place a lookup finds an earlier fix. The risks are a noisier failure list and analysis totals that now count landed fixes, both named above.

## Second-pass review

**Reviewer:** One Decision Card (non-author), CONCUR, harm found: none. One review round, read 12 Dec 2026 03:03-03:10 PT on staged tree 000a1779; nothing was run.

Checked with no harm found: a close needs a later successful pull-request run of the same check name on the same branch and a PR number shared by both commits. Main and master records, push-run records and PR merge commits are skipped, and a fork commit with no PR stays open. A timed-out or cancelled record yields no check name, so it is never closed. A pass on a new head of the same PR after a force-push closes the record, which is the intended reading. Each tick has one shared budget of 60 gh calls, cached and resumed by cursor, on the six-hour lease-gated tick. The update() detail key writes both halves in one versioned write, with ifMatch and three attempts. LandedFixRecorder.publicText strips tokens, emails, home and .instar paths, channel and message ids, topic numbers, long numbers, echo-* names and short hex ids.

Residuals the reviewer recorded, none of them harms:
(1) A legacy record with no event marker on a non-main branch is treated as closable. It closes only on a later passing PR run on the same PR, which is still a true 'fixed later'.
(2) LandedFixRecorder is not lease-gated: each machine writes its own resolved records into its own ledger. If the ledger is ever pooled, the fix-commit dedupeKey keeps one row per fix per machine; worth a look then.
(3) A re-run that passes under the same run id closes the record, so a flaky failure fixed by a re-run closes too.

Tests a screen should run: tests/unit/LandedFixRecorder.test.ts, tests/unit/failure-learning-sources-wiring.test.ts, tests/integration/failure-learning-real-source-tree.test.ts, tests/unit/CiFailurePoller.test.ts, tests/unit/CiFailurePoller-wiring.test.ts, tests/unit/FailureLedger.test.ts, tests/unit/FailureLedger-ingestion-substrate.test.ts, tests/unit/RevertDetector.test.ts, tests/unit/awareness*.test.ts, tests/unit/no-silent-fallbacks.test.ts.

## Evidence pointers

- `tests/unit/LandedFixRecorder.test.ts`: a fixture git repository in a temp dir with real git. A correction with a Seen before section gives one record with all four lines and the earlier line; without the section it falls back to the corrects text; a message-only correction gives one record; a capability, a no-behaviour-change and an undeclared commit give none; two fixes in one commit give two records; a re-scan (same recorder and a new one) gives no duplicate; a body with a home path, an email, a session name, a hex id and a topic number gives a record with none of them; malformed text writes nothing, does not throw and is logged once; an existing record keeps its version and status; the per-pass limit carries the rest to the next pass.
- `tests/unit/failure-learning-sources-wiring.test.ts`: the recorder is constructed with the real ledger when failure learning is on, and not when the switch is false or failure learning is off.
- `tests/integration/failure-learning-real-source-tree.test.ts`: a full pass with the default git path on the real source tree is not refused by the source-tree guard.
- `tests/unit/CiFailurePoller.test.ts` (new block, real in-memory ledger, a `gh` fake that answers by argument): a refusal then a pass on the same pull request closes with the note; a pass found by the branch-scoped read; a passing re-run of the same commit; a refusal then another refusal stays open; an earlier pass, a pass on a different pull request and a pass of a different check do not close; a push failure on main never closes and costs no extra call; a record filed from a push run never closes; an older record whose commit is a merge commit never closes, and the same older record on a pull-request commit does; a stale version loses and the retry closes; a write that keeps losing stops at three and leaves the record open; the call budget bounds a poll and the next one carries on; a failed pull-request read leaves the record open and filing still runs.
- The tests were written and not run by the builder (no tests on the build machine). The screen runs them.
