# Side-Effects Review — Needs-you read-only replay route (spec piece 4, §9)

Tier 2, driven by the converged and approved spec `docs/specs/needs-you-owner-source-adapters.md` (§9, Verification and rollout). Four code files (`src/server/needsRoutes.ts`, `src/server/routes.ts`, a new unit test and one added end-to-end check), The governing spec is not edited. Its one dated follow-up line (§6, the signed cross-machine question forward, target 11 Dec) trips the orphan-deferral scan. Three earlier commits on this spec cleared that scan with the logged override. That item is now a tracked commitment, CMT-2655 <!-- tracked: CMT-2655 -->, so this commit uses the same logged override instead of editing a converged spec. About 300 lines, most of them the replay function and its tests. Effort: no new spec rounds (the spec converged in 6); first commit attempt.

## Summary of the change

`GET /needs/owner-admission/replay` answers what the owner-admission gate would do with this agent's live Needs-you rows, for every client contract, without switching the gate on. It returns one entry per row with:
- its placement today (gate off);
- its placement under the schema 1 noise filter (installed apps, no header or `in-place-v1`);
- its placement under schema 2 (`in-place-v2`): admitted, kept as today, hidden or absent;
- the verdict behind each placement, and the stored facts the gate read.

It also returns the count, completeness and could-not-check list for each projection, and a summary.

How it is built:
- Three fresh composer instances, one per projection, share a single memoised set of source reads. So every projection sees the same input, and the live composer's cache and grace copies are never touched.
- The composer gains an optional `onVerdict` observer, set only on the replay's composer; the live composer has none. `classify` gains a mode argument so the observer knows which projection a verdict belongs to. Behavior of `classify` is otherwise unchanged: it still returns the provider's result and rethrows a provider failure to the same caller.
- `routes.ts` builds the gated provider once, whatever the flag says. The live list still receives it only when `needsYou.ownerAdmission.enabled` is true. The replay always receives it.

Request ids and account addresses are removed from the output:
- Ids from trust requests, approvals, action approvals, shipping approvals and secrets are digested to `h:<12 hex>`.
- Email addresses in titles and in row ids become `[account]`. Some row ids, such as attention groups, are built from the title; the first test run caught one leaking through an id.
- Actions are not output.

## Placements, so nothing looks lost by accident

Each row reads one of these placements:
- shown, admitted or kept-as-today: on the list.
- hidden: a known negative.
- diverted or held: admission sent it to the agent or held it.
- covered: a Chief of Staff wait shown once, through its own Work Board card.
- merged: folded into another row of the same list by schema 1 combining.
- could-not-check: the provider could not answer, so the row stays as today.
- absent: none of the above.

`summary.unexplainedAbsentV1` and `unexplainedAbsentV2` count rows shown today that are absent with no reason. Both must be 0 before the flip (§9: no real row lost). A schema 2 id-clash suffix (`#<source>`) is removed, so one source row stays one replay row.

The first fresh review (tree 2d64bcff) did not concur. It found:
1. the clash suffix splitting a row;
2. diverted, held and covered rows reading as absent;
3. merged rows unlabelled;
4. a null verdict crashing the replay;
5. no could-not-check placement.

All five are fixed, with tests. The second review (tree 90841d02) found the fixes could still hide or miscount a loss:
1. a row shown today could be labelled merged;
2. could-not-check overwrote every placement and skewed the hidden count;
3. a covered row with a clash suffix went unmatched;
4. the summary did not count held, diverted or covered rows that are shown today;
5. schema 2-only rows read "merged".

Now:
- merged is never applied to a row shown today;
- could-not-check only replaces an on-list placement (an absent row stays absent, with the failure kept in its facts);
- the suffix is removed for placements too;
- heldInV2, divertedInV2 and coveredInV2 are counted;
- schema 2-only rows read not-in-schema-1.

## Deviations from the spec, stated

1. **Principal.** The spec describes a distinct `replay-owner-device` principal kind that every challenge, disclosure and execution route refuses. This build passes no request at all to the provider. The only adapter that reads the caller is the trust-request adapter, which admits in place only for a device and opens a disclosure. With no request it returns "kept as today", which is visible. So the replay can never mint a disclosure or produce anything an action route could accept, and there is no new principal kind for a route to forget to refuse. The cost: the replay reports an owner trust change as kept-as-today where the owner's phone would see it admitted in place. Both are visible, so no real ask is misreported as lost. The answer states this as `principal: "no-device"`.
2. **Ladder evidence.** The spec says `owner-ask-preservation` and `owner-ask-lost` are recorded on each replay. Whether a row is a real ask is the human verdict that Project Alignment gives and the Chief of Staff reads a second time, not something this route can know. Recording either metric from the route alone would claim a judgment that was never made. So this route records no ladder evidence. Recording it from the verdicts is a gap registered as commitment CMT-2654 <!-- tracked: CMT-2654 -->.

## Decision-point inventory

None added. The route is a read-only observer: it gates nothing, blocks nothing and writes nothing. The gate's own decisions (`classify`, the floor, the provider) are unchanged.

## 1. Over-block

No issue identified. Nothing is blocked. Only this agent's own bearer token may call it (403 otherwise). A phone or team person cannot, which is the spec's rule.

## 2. Under-block

The replay shows the gate's verdicts, not whether a row is truly an ask; that is the human verdict (§9). Device-bound admissions read as kept-as-today (deviation 1).

## 3. Level-of-abstraction fit

The replay runs the real composer and the real provider, not a copy of their logic, so it cannot drift from what the live list would do. The observer hook is the narrowest seam that exposes hidden rows, which never reach a list.

## 4. Signal vs authority compliance

A pure signal: it reports what the gate would do, and the flip decision stays with the Chief of Staff (spec, "Flip readiness").

## 5. Interactions

- Fresh composers: no shared state with the live `/needs` cache or the schema 2 grace store (unit test: the live answer before and after a replay is byte-identical).
- One memoised read per source path per replay (unit test).
- The reads go through the server's own loopback like `/needs`, so a replay costs about one live list read.

## 6. External surfaces

A new bearer-only GET route. No other agent, user or system sees anything new.

## 6b. Operator-surface quality

The operator never sees this route directly. Project Alignment uses it to prove the flip is safe before Justin's list changes.

## 6c. Delight the user

Indirect: it is the proof step that lets the noise leave Justin's list without losing a real ask.

## 7. Multi-machine posture

Machine-local by design. Each serving machine replays the rows it would itself compose (pooled sources are read pooled, exactly as `/needs` reads them), and the answer names `machineId`. The spec requires the run on the serving holder before the flip.

## 8. Rollback cost

Revert the commit. No state, no migration, and the flag is unaffected.

## Conclusion

Safe, read-only, and reversible. It provides the evidence the spec requires before the owner-admission flip.

## Second-pass review (if required)

Required: the change touches the owner-admission gate's code path (the `classify` seam). Reviewer verdict appended below before commit.

Fresh independent reviewer subagent, three reads (21:30 to 21:36 PT, 2 Dec):
- Read 1, tree 2d64bcff: DO NOT CONCUR, five placement findings.
- Read 2, tree 90841d02: DO NOT CONCUR, five follow-on findings.
- Read 3, tree c34837b1: **CONCUR.**

The reviewer confirmed:
- all findings are fixed;
- the live composer is unchanged when no observer is set (every new call is optional and its arguments are never evaluated);
- the route is bearer-only and read-only, with no request reaching the provider.

One cosmetic note was left as is: `hiddenInV1` also counts an unexplained-absent row, so a real loss would show in both counters. That errs on the safe side.

## Evidence pointers

- Unit: `tests/unit/needs-owner-admission-replay.test.ts` covers bearer only; 503 without the provider; flag-off projections over the 29 Nov live shape (noise hidden, real asks visible on every contract); read-only (one read per path, live answer unchanged); no request id or address in the output; flag on.
- E2E: `tests/e2e/needs-read-alive.test.ts` boots on the production path: 401 unauthenticated, 200 bearer with `flagOn: false`, and the live list stays schema 1.

## Class-Closure Declaration (display-only mirror)

No class declared: no self-action, loop or notification surface is touched.
