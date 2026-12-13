# Side-Effects Review — name which graph framing field is not ready

**Version / slug:** `graph-framing-error-split`

**Change class:** correction — corrects: observed: on the Studio main check of 5d0d5fc2 (12 Dec 2026 14:50 PT) graph-owned-controller-framing failed its first pass with graph-control-framing-not-initialized, a code shared by three different missing fields, so the cause could not be named — surface: ConversationGraphDefault.sendFramedTransition

## Summary of the change

- `src/server/ConversationGraphDefault.ts`, `sendFramedTransition`: the one check `!privateFrames || !runtimeValue || !custodyAuthorityValue` that threw `graph-control-framing-not-initialized` becomes three checks in the same order, throwing `graph-control-framing-frames-not-initialized`, `graph-control-framing-runtime-not-initialized` and `graph-control-framing-custody-authority-pending`. The receive path's `control-source-begin` check (frames only) keeps its existing code.
- `GRAPH_DEFAULT_ERROR_CODES` gains the three new codes, so `restoreFailureCode` copies them, and the existing test that pins the set to every code thrown in the file stays exact.
- `tests/unit/conversation-graph-default-report-throttle.test.ts`: the copy test names the three new codes.

Harm prevented: a first-pass graph failure that costs the main check its clean reference, and with it a 44-minute Studio check per landing, with no way to tell which field was missing. The leading hypothesis is that the custody authority is created only once no member still waits on its peer publication (compose, line 270), while the runtime and frames come up regardless. Under load the publication is late. This change turns that hypothesis into a reading on the next occurrence.

## Decision points
- **Same behavior:** every case that threw still throws, at the same point and before any send. Only the message differs.
- **Codes are fixed strings:** no field values, ids or free text go into the message.
- **No wait added:** making the framed send wait for a pending publication is the likely real fix. It changes custody timing, so it waits for this reading and for #4637 (graph peer deadline, fixture 30 s), which may already remove the late publication.

## Self-action
unbounded-self-action: closed. No new action; one throw becomes three throws of the same kind.

## Signal vs authority
No change: the check refuses exactly as before.

## Multi-machine posture
Same on every machine. A peer on an older build still sees a refusal for the transfer either way.

## Rollback cost
Revert the commit. No state or schema change.

## Seen before

Searched: graph-control-framing-not-initialized | sendFramedTransition | custodyAuthorityValue (main source, this week's main-check logs, graph cars)
Found: #4637 graph-peer-deadline (dab05acb, with the publisher), which gives fixture peers a 30 s deadline after graph integration files failed on 5 s peer calls under load
Differs: that change gives slow peer calls more time. This one names which framing field was missing, so the next failure says whether the cause is a slow publication (covered by #4637) or something else.

## Second-pass review

**Reviewer:** Scaling the Test Line (echo-scaling-the-test-line), an independent session that wrote none of this change, 12 Dec 2026 14:56 PT: CONCUR on exact tree a7123ef6.

> Old code has no source/test matcher outside the error registry and throw sites. Same short-circuit order and send/no-send outcome; only fixed allowlisted sender error text changes, and receiver behavior stays the same. Diff check clean; no runtime tests run in this review.
