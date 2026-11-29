# Side-Effects Review — A Local Verify peer that takes work while busy

**Version / slug:** `verify-peer-takes-work-when-busy`
**Date:** `2026-11-29`
**Author:** `echo (Pipeline Strategy session)`
**Second-pass reviewer:** `an independent fresh reviewer read the first staged tree and concurred with seven notes (a vacuous ordering test, main not excluded, wording); all were applied and the reviewer re-reads the final tree before the commit slot`

## Summary of the change

Tier 1 (small, reversible, off unless set). `parsePeers` in `src/localVerify/peer.ts` carries an optional `takesWorkWhenBusy: true` from a coordinator peer entry. `LocalVerifyService.fitPeers` keeps a peer carrying it when the resource check refuses with `machine-busy` or `load-unknown`, sorts it behind every peer with measured headroom, offers it pull requests only (never `main`), and audits each use as `peer-busy-allowed`. No other file changes behaviour. The shared busy rule in `src/core/machineResourceProfile.ts`, session placement, heavy-work placement and the verifier policy hash are untouched.

Why: the operator's laptop is a 16-processor, 128 GB machine shared with other projects. Its load reading sits above the fixed busy line of 1.0 per processor nearly all day, so it was never offered a run, and the operator said on 29 November 2026 that verification comes first on that machine and that he will say if it becomes a problem.

## Decision-point inventory

- `LocalVerifyService.fitPeers` — modify — for a peer with the opt-in, two refusal reasons no longer drop it; every other reason and every peer without the opt-in behave as before.
- `LocalVerifyService.dispatchOnce` (the per-peer choice) — modify — a peer kept only by the opt-in is offered pull requests, never `main`, the same restriction a small-peer trial and a restart pause already use. When it has nothing to take, only its own turn ends, so a later peer in the same pass can still be offered `main`. In a pass where the same machine reads as having headroom it is an ordinary peer.
- `parsePeers` — modify — carries the field only when it is exactly `true`.

---

## 1. Over-block

**What legitimate inputs does this change reject that it shouldn't?**

None. The change only ever keeps a peer that would otherwise be dropped.

## 2. Under-block

**What failure modes does this still miss?**

An opted-in machine that is too loaded to finish a lane inside the fixed time limits is now offered the run and can fail it on the deadline; that costs one verification attempt and the pull request is re-queued, as with any peer error today; three such failures in a row open that peer's breaker for 30 minutes and raise the existing `local-verify:peer-breaker` item. It is never sent `main`, so a load-induced failure cannot open the main-red hold. The opt-in does not look at processor use, so it cannot tell "load inflated by disk waits" from "every processor busy". A per-peer busy threshold or a processor-based reading would be finer; this is the blunt, named version, and the audit line records the load reading so the finer rule can be sized from real use. `machine-busy` is wider than a load number: the shared rule also returns it when the machine's own verdict is `saturated` or `impaired` (event-loop lag, sessions full), so the opt-in overrides those too. A peer on older code that reports no memory-pressure field but reads `impaired` because of memory would be overridden as busy; the peer's own refusal (`peer-busy` when its memory check trips) is the backstop there. `load-unknown` is overridden too: a machine whose reading is missing is offered work without knowing its load, which is the case observed (the reading for that machine lapses between reports).

## 3. Level-of-abstraction fit

**Is this at the right layer?**

Yes. The busy line is a pool-wide rule that also governs session placement; changing it there would loosen it for every machine and every kind of heavy work. The peer list is where the operator already names which machines verify, so a per-entry field keeps the exception next to the thing it excepts and inside Local Verify.

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

**Does this change hold blocking authority with brittle logic?**

No. It removes a block for a named machine on the operator's explicit setting. The resource check remains a signal that orders peers and skips the unmarked ones; the decision that a machine may be used while busy is the operator's, recorded in configuration, and never inferred.

## 4b. Judgment-point check (Judgment Within Floors standard)

**Does this change add a static heuristic at a competing-signals decision point?**

No new heuristic. It adds an operator-set exception to an existing fixed threshold. The floors that protect a run from failing for physical reasons (memory pressure, machine size, pool membership) are kept and are covered by tests.

## 5. Interactions

**Does this interact with existing checks, recovery paths, or infrastructure?**

- Peer ordering: an opted-in busy peer gets an infinite score, so it sorts after every peer with a measured score; ties keep the configured order. A peer with headroom is never displaced.
- Small-peer trial: unchanged; that branch is evaluated first and does not read the new field.
- Memory notices: `noteMemory` is still called before the new branch, so a memory-pressured peer still raises its notice and is still skipped.
- Skip audit: the override uses its own rate-limit key, so it neither suppresses nor is suppressed by a `peer-skipped-resource` line for the same machine.
- Verifier version and policy-hash match, the peer's own enabled switch, key pinning: checked after `fitPeers` for every peer and unchanged, so "busy" is the only thing the opt-in waives.
- Peer breaker, lease checks, signed results, lane deadlines: all downstream of `fitPeers` and unchanged. A run that misses a lane deadline on a loaded machine is handled as any peer error.
- Other callers of `parsePeers` (failed-file diagnosis, line steward): they receive the extra optional field and ignore it.
- Open pull request 4028 adds `maxLoadPerCore` to the same parser. The two fields are independent; whichever lands second resolves a small textual merge in `parsePeers`. If both are set on one entry, 4028's ceiling is checked at offer time and can still hold the offer.

## 6. External surfaces

**Does this change anything visible outside the immediate code path?**

One optional configuration field on existing peer entries and one new audit event name in the Local Verify log. No API route, dashboard, message, or agent-installed file changes. Existing configurations parse to the same value as before.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

Not applicable: no operator surface is touched.

## 6c. Delight the user (Delight the User standard)

Not applicable: no screen a person sees is touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

**When this agent runs on MORE THAN ONE machine, what is this feature's posture?**

Coordinator-local by design: the peer list is read on the machine that holds the lease, and the opt-in is acted on only there. A peer machine does nothing with the field. If the lease moves to another machine, that machine's own peer list applies, exactly as for the peer list today; an operator who wants the exception to follow the lease sets it in each machine's list.

**Status surfaces:** none added or changed.

## 8. Rollback cost

**If this turns out wrong in production, what's the back-out?**

Remove the field from the peer entry: the setting is read live and the next offer follows the normal rule. Reverting the commit removes the field and the audit event; a configuration still carrying the field is then ignored. No stored state, no migration.

## Conclusion

A narrow, named, audited exception that the operator asked for in plain words, with the physical floors kept. The honest limitation is that it is blunt (no threshold), which the audit data is meant to refine.

## Second-pass review

**Reviewer:** independent general-purpose subagent (Claude), 2026-11-29 13:24 to 13:31 PST, given the staged tree and the changed files only, with no author context.

**Independent read of the artifact: concur, after three rounds.** Round 1 (tree e72c02db): concur with seven notes, no blocking finding. The notes: the ordering test passed even with the feature reverted or sorting by the raw score; `main` was not excluded for a busy-admitted peer; `machine-busy` also covers the machine's own saturated or impaired verdict, which the documents did not say; repeated deadline failures open the peer breaker; the "measured headroom first" wording; a stale type comment in the wiring; and a tight margin on the instruction-size headroom test. All seven were applied (stronger ordering test, the `main` exclusion with its own test, the wording, the type, a shorter awareness title). Round 2 (tree c6b44045): concur with two notes: a busy-admitted peer with nothing to take ended the whole dispatch pass, and "pull requests only" was stated too broadly. Both applied (only that peer's turn ends; "while it reads busy"). Round 3 (tree 781055b3): concur, no finding; the reviewer traced that returning `skip-peer` leaves no reservation or marker half-set, causes no loop and no repeated audit line.

A point raised after the commit by the verifier's owner, recorded here and in the pull request: arbitration picks its peers without reading the resource check at all, on main and in this change, so a busy peer can still be an arbiter. This change does not alter that; the per-peer lane limit change that follows closes it.

## Evidence pointers

- `tests/unit/localVerify/peerVerifier.test.ts`: parser accepts exactly `true`; override for `machine-busy` and `load-unknown`; never for `memory-pressure`, `machine-too-small`, `not-in-pool`; a peer with headroom goes first even when the busy peer has the lower raw score; a peer kept by the opt-in is not sent `main` and still takes a pull request; unchanged without the setting.
- Local Verify log on the lead machine, 29 November 2026: `peer-skipped-resource` for the laptop at 21:10:25 UTC (`machine-busy`) and 21:12:45 UTC (`load-unknown`) within three minutes of being added as a peer.
- Not covered: no integration or end-to-end test drives a real busy peer; the behaviour is a pure selection function and is tested at the service level with the same harness as the existing peer-fit tests.
