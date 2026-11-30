# Side-Effects Review — Needs-you schema 2 grace copy for a failed source

**Version / slug:** `needs-you-grace`
**Date:** `2026-11-30`
**Author:** `Echo (Design Standards build session, Mac M5)`
**Second-pass reviewer:** `Codex (codex exec, GPT family, read-only sandbox), see the Second-pass review section`

## Summary of the change

A fix on the Needs-you stack, driven by the converged, approved spec `docs/specs/needs-you-owner-source-adapters.md` (§1: "no real ask is lost"; "a source whose read fails entirely is reported in `couldNotCheck` by name ... never reported as empty"; §4: the provider reads only the source results this read already fetched). Built on piece 4 (`1207e3906`, not pushed). Tier 2 (same spec, same gate). Raised in piece 4's review (Codex round 3; `upgrades/side-effects/needs-you-adapter-c.md` §2) and handed to this session by Design Standards.

**The problem.** Schema 2 (`in-place-v2`, the composer's `strict` mode) composed from an empty source store on every serve, so it had no grace copy. A source whose read failed after a good poll lost its rows for that serve on schema 2 clients, while schema 1 kept them for `NEEDS_GRACE_MS` (120 s, the console's own grace). The source was named in `couldNotCheck`, but a real ask briefly disappeared from the in-place list.

**The fix** (`src/server/needsRoutes.ts`, about 80 lines):

- **A grace copy per owner principal (§4).** The composer keeps `strictLastGood`: per owner principal (device key hash and device person, as the route's cursor binding uses), per source, the last good raw rows of schema 2 (its rows differ from schema 1's, so the two copies never mix). Each schema 2 read still works in its own fresh store; before `surfacedNeeds` runs, the principal's copies still inside `NEEDS_GRACE_MS` are seeded into that store for the sources this read asked about. `surfacedNeeds` (`dashboard/console/needs-model.js`, unchanged) already serves a failed source's last good rows inside the grace period and drops them after it, for both the failed-read and the `UNREADABLE` paths.
- **Ordering.** Each schema 2 read takes a monotonic sequence number when it starts. After `surfacedNeeds`, the read records every source it built (an empty result included) and, for a conditional source it did not read (feedback when the merge watcher does not show a maintainer's agent), a deletion marker, as schema 1 drops that history. Per source, the newest read wins, so an older, slower read can never overwrite a newer copy or bring back rows a newer read found gone or cleared, on a principal with or without an earlier copy.
- **Bounded.** Past `NEEDS_GRACE_PRINCIPALS` (32), the principal idle longest is dropped, but only one with no schema 2 read in flight and no live grace rows (non-empty rows inside the grace period). The sweep runs after each commit and again when a principal's last read ends. So the map can pass the cap only by owner principals that read in the last two minutes or are reading now.
- **Grace rows are marked and kept as today.** Each schema 2 row from a source in `surfaced.failed` is marked `grace`. `finish` serves it through `keepAsToday`: `legacy: true`, the legacy parser hint, its existing link action. It is never sent to the provider, so it is never admitted in place and never hidden.
- **Never evidence about another row.** Grace rows are left out of the provider's context rows (`OwnerNeedsSourceContext.rows`; for example the `feedback` adapter's "every PR has a surviving shipping-approvals row" check). The context `results` already excluded them (`surfaced.built` only). In the one-row-per-card pass (`suppressCoveredWaits`), a grace Work Board card never suppresses a Chief of Staff row, and a grace Chief of Staff row is never removed behind a fresh card.
- The source stays `failed`, so `couldNotCheck` names it and `complete` is false, inside and after the grace period.

Size: 1 source file (+78/-9), 1 new unit test file (22 tests), this artifact and a release-note fragment. Effort: six Codex review rounds (rounds 1 to 4 each found a real ordering or evidence defect; round 4 led to the simpler newest-read-wins design), one commit. Six rounds on a change this size is out of line; the reason is that sharing a grace copy across overlapping reads is a concurrency problem, and each round closed a real race.

## Decision-point inventory

- Needs-you composer, schema 2 rows of a failed source: **modify**. From "absent" to "kept as legacy rows within the grace period".
- Owner-admission provider: **unchanged**. It is simply not consulted for grace rows.
- One-row-per-card pass: **modify** (narrowed: grace rows are not evidence).

---

## 1. Over-block

This change removes no row. A row that the provider would hide on a good read (agent work, a known non-ask) is kept as a legacy row while its source's read is failing, for at most the grace period. That is noise, never a loss, and is the same behaviour schema 1 already has (`needs-owner-source-adapters.test.ts`, "a failed source never becomes a basis for hiding"). A recorded design note for Design Standards, below.

## 2. Under-block

- A source that fails on the very first read after a server start has no grace copy, so it shows no rows and is named in `couldNotCheck` (tested; same as schema 1).
- Past the grace period the rows drop and the source stays named (tested; same as schema 1). The spec accepts this: the list says it is incomplete, never "nothing waiting".
- The attention queue and promises are built from Home's reads, not from `NEED_SOURCES`, and have no grace copy in either schema. Unchanged by this fix; schema 1 and schema 2 agree.
- A source switched off after a good read drops its rows without a grace copy (`surfacedNeeds` skips off sources). Unchanged, and identical in both schemas.

## 3. Level-of-abstraction fit

The grace window lives in one place, `surfacedNeeds`, shared by the console, schema 1 and now schema 2, so the three cannot drift. The composer only marks which rows are a grace copy and refuses to classify them. No new constant: schema 2 uses `NEEDS_GRACE_MS`.

## 4. Signal vs authority compliance

- [x] No new brittle check holds blocking authority.

The change only keeps rows that were already shown on the last good read. It adds no hide and no admission. Admission keeps its single authority (`admitOwnerNeedsCard`), which never sees a grace row.

## 4b. Judgment-point check

No new judgment. The spec's conservative default ("unknown keeps every row as today") is applied to a failed read, which is the unknown case.

## 5. Interactions

- **Schema 1.** Its store (`legacyKnown`) is unchanged and separate; a schema 2 read never feeds it (tested: schema 1's first read after only schema 2 succeeded has no grace copy of its own). Schema 1's answers are byte-for-byte unchanged (all 30 tests in `needs-owner-source-adapters.test.ts`, including the gate-off byte comparison, and all 41 in `needs-read.test.ts` pass).
- **Overlapping schema 2 reads.** Each read works in its own store, so one read never sees another's results as fresh (`freshRows`, `builtResults` and the provider context come from this read only). Only last good copies persist, newest read wins per source (tested: an older read never revives a cleared copy or overwrites a newer one, including on a principal with no copy yet and in the same millisecond).
- **Who sees the copy.** Copies are kept per owner principal, so one device never seeds another device's grace list (tested). Source reads are the server's own loopback reads, the same for every owner, so even a shared copy would show nothing new; the per-principal split follows §4.
- **Paging.** A grace row is a legacy row, so the schema 2 digest changes when a source flips between fresh and grace; an open cursor then gets `needs-cursor-stale` and the client restarts from page one, as for any change in what a row asks.
- **Adapters (a), (b), (c).** Their verifiers are never called for grace rows. Adapter (c)'s per-serve relogin read is unaffected: an `accounts` row in its grace copy stays as today with its link and is never an instruction row.

## 6. External surfaces

- **Owner clients, `in-place-v2`, flag on:** during a source outage of up to two minutes, that source's last rows stay as `legacy: true` rows with their existing links (the appendix shape for legacy rows), and the source is named in `couldNotCheck`. Previously they disappeared for that time.
- **Schema 1 clients, team reads, flag off:** no change.
- **Persistent state:** none (in-memory, per server process, bounded as above). No new route.

## 6b. Operator-surface quality

Not applicable: no new copy or layout. A grace row is presented exactly like any legacy row.

## 7. Multi-machine posture

**Proxied-on-read**, unchanged: the composer runs on the serving machine and each source keeps its declared posture (`NEED_SOURCE_POSTURE`). The grace copy is in-memory on the serving machine, machine-local by design: it is a short-lived cache of that machine's own last good read, the same as schema 1's. No notices, durable state or URLs are added.

## 8. Rollback cost

Revert the commit: schema 2 goes back to composing fresh on every serve. Nothing is stored, nothing migrates.

## Design note for Design Standards

A row the provider would hide (for example a "looks done" confirmation card) reappears as a legacy row while its source's read fails, for at most two minutes. Built the conservative way (keep the row, never hide on a read that cannot be checked), matching schema 1. The alternative, remembering the last good read's hidden verdicts and continuing to hide them during the grace period, would hide a row on facts that can no longer be checked, which the spec's §1 rules out.

## Conclusion

Implements §1's "no real ask is lost" for schema 2 during a source outage, by the same grace window schema 1 uses. Tests: `tests/unit/needs-v2-grace.test.ts` (22 tests): kept as legacy and named; an unreadable 200 answer uses the copy too; never admitted; never another row's context or results; a would-be-hidden row kept; neither side of the one-row-per-card pass uses a grace row; dropped and still named after the grace period; recovery admits from the fresh read; no copy on a first-read failure; per-principal copies; overlapping reads; an older read never revives a cleared copy or overwrites a newer one (warm principal, cold principal with a deletion marker, cold principal with only empty results, same millisecond); a conditional source losing and regaining eligibility; good, then off, then failed on both schemas; a refresh in flight kept at the cap; an empty newcomer at the cap never costs a live principal its copy; schema 1 unchanged and separate. Three tests fail on the base commit (the row is absent), and each ordering and suppression guard was checked by removing it and seeing its test fail. Neighbouring files `needs-owner-source-adapters.test.ts` (30) and `needs-read.test.ts` (41) pass unchanged. Type check clean. All runs through the M5 heavy-job wrapper (label needs-grace, Node 24), at most three unit files per run; no server-starting suite. Clear to commit locally; no push, no pull request.

## Second-pass review (if required)

**Reviewer:** Codex (codex exec, codex-cli 0.172.0, GPT family, read-only sandbox, stdin closed with `< /dev/null`, prompt passed as an argument)

Reviews are saved as /tmp/needs-grace-codex-r1.txt to r6.txt on the M5 (not committed). No round had a tooling failure.

- **Round 1: concern.** Blocking: a fresh card could still remove a grace Chief of Staff row; overlapping reads shared one working store and could take each other's results as fresh. Should-fix: the copy should be per principal (§4); transition tests. Grace for attention, promises and action approvals was put out of scope on purpose (schema 1 has none either); Codex agreed in round 2. All others fixed.
- **Round 2: concern.** Blocking: an older read could revive a copy a newer read cleared. Should-fix: eviction order; two transition tests. Fixed with a read sequence and deletion markers.
- **Round 3: concern.** Blocking: on a principal with no copy yet, the newer read's deletion marker had nowhere to land. Should-fix: an empty principal could take a live one's slot; test timing. Fixed.
- **Round 4: concern.** Blocking: a newer empty read on a cold principal, and an unrelated eviction losing ordering for a read in flight. Fixed by a simpler design: every built source is recorded, newest read wins, and principals with a read in flight or live rows are never evicted.
- **Round 5: concern, no blocking.** Should-fix: sweep again when a read ends; the cold test still allowed a marker. Both fixed (the cold test now fails if empty writes stop creating a store).
- **Round 6: concern, no blocking.** Should-fix: grace is measured from the read's start time, so a read failing across the expiry edge keeps rows for up to the read time (at most the 10 s read budget). **Kept on purpose:** schema 1 measures grace the same way, the brief asks for the same grace period as schema 1, and the error is toward keeping a row (recorded for Design Standards). Nit: the empty-newcomer test does not observe the cap cleanup itself (no test seam for the map size); recorded, not changed.

Outcome: every blocking finding is fixed and tested, and the last two rounds found none. The one open should-fix is a deliberate match with schema 1, recorded above.

**Reviewer (final, 2026-11-30 13:02 PT):** a fresh Codex reviewer (codex exec, GPT family, read-only, stdin closed), started by Design Standards after today's review hold was lifted, reviewed 9aa10c8b5 with no author context beyond the stated intent. VERDICT: CONCUR, with four non-blocking notes: (1) a source switched off and then failing inside the window brings back its earlier rows as legacy, the same as schema 1 (design note 4); (2) grace rows are excluded from admission, hiding and the covered-wait pass on both sides; (3) schema 1 is unchanged by inspection and by the existing byte comparison; (4) the expiry test and the standalone context test would also pass on pre-fix code, while the suite as a whole covers both behaviours. The release note's test count was corrected from 8 to 22. This supersedes the earlier non-blocking concern recorded above.
