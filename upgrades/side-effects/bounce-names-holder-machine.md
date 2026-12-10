# Side-Effects Review — a "no session holds" notice names the one machine that does

**Version / slug:** `bounce-names-holder-machine`
**Date:** `2026-12-09`
**Author:** `Echo Bugs (echo-bugs-codex-sessions-refuse-agent-me)`
**Second-pass reviewer:** `Gap Fixes (echo-gap-fixes-go-live), message ccd634df`

## Summary of the change

`SenderNotifier.onFailure` (src/messaging/SenderNotifier.ts) gains an optional `holderElsewhere` lookup. It is asked only when the failed message's `failureReason` is `no-session-holds-this-role` and the message was addressed to this machine, to `local`, or to no machine. When exactly one other pool machine reports a running session of that exact name, the notice reason becomes "held on machine <id>, not this one: resend with to.machine set to it". server.ts wires the lookup the way the phone terminal already asks: each peer's `GET /sessions` through `poolPeerFetch`, at most `PEER_LOOKUP_MAX` peers, `PEER_LOOKUP_TIMEOUT_MS` (3 s) each, matched with `peerRowsMatch`. The pure count is `soleHolderMachine()` in the new src/messaging/holderElsewhere.ts. Named harm prevented: lost time and a wrong-place order, because the sender did not know which machine held the session (Chief 93cc063a: two orders on 9 Dec, at 13:38 and about 13:50, each relayed by hand).

## Decision-point inventory

One decision point: does the notice name a machine? It is invariant: exactly one peer answered "found" means name it; anything else keeps today's reason. Nothing is routed, typed, or retried differently.

## 1. Over-block

None. Nothing is blocked; only the notice's words change.

## 2. Under-block

If a peer does not answer in 3 s and holds the name, the notice reads as today (no hint). If two machines run the name, no machine is named (Chief: "No change when zero or several machines hold the name").

## 3. Level of abstraction

The count and wording are pure (holderElsewhere.ts) with unit tests; the notifier decides when to ask; server.ts supplies the network reads.

## 4. Signal vs authority

Signal only: words in a notice to the agent's own sending session. The message stays failed; nothing is forwarded.

## 5. Interactions

The lookup runs inside `onFailure`, which is already async and called with `void` from the router and the dead-letter path, so delivery is never waited on. Worst case it adds 3 s before the notice. The notice field cap (120 characters) holds the new wording whole (98 characters with a 34-character machine id). The undelivered counter path (senders that are not sessions) is not looked up.

## 6. External surfaces

One read per peer of `GET /sessions` with the pool bearer, the same call the phone terminal makes, and only on a local "no session holds" failure with a running sender session. No new route, config, migration, or message to a person.

## 7. Rollback cost

Revert the commit; the notice returns to today's words.

## Tests

tests/unit/sender-notice-holder-elsewhere.test.ts: `soleHolderMachine` (one, two, failed, none); a single holder named with the whole id; no machine and this machine's id treated as local; no holder or a throwing lookup keeps today's reason; other reasons and other-machine messages are not looked up; unwired lookup changes nothing.

## Second-pass review

**Reviewer:** Gap Fixes (echo-gap-fixes-go-live), message ccd634df, 17:38 PT 9 Dec: CONCUR at tree ef044fd6, no named real harm. Checked: the message stays failed and nothing is forwarded; only the words of a notice to the agent's own sending session change, never to a person; the lookup runs only for no-session-holds-this-role addressed to local, this machine or none, at most 16 peers x 3 s inside the already-void onFailure; any throw or non-single answer keeps today's reason; the bearer goes only to pool peer URLs via poolPeerFetch, the same call the phone terminal makes. One review round, done.
