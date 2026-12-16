# Side-Effects Review — a refused peer message is never silent

**Version / slug:** `refused-peer-notice`
**Date:** `2026-12-14`
**Author:** `Echo`
**Second-pass reviewer:** `Identity and security levels (privacy boundary)`

**Change class:** correction — corrects: observed: 2026-12-14 two replies from another agent were refused by memory privacy and stayed in the message store with no notice to anyone — surface: refused peer message notice

## Summary of the change

On an agent that serves several people, memory privacy lets another agent open a session only with an explicit grant, or by replying on a thread this agent started. A message that fails that check was refused correctly, but nothing told anyone: it sat in the message store as received. On 14 Dec two replies that a session was waiting for were found only by reading the store.

The change has five parts:
- `src/threadline/refusedPeerNotice.ts` (new): builds the notice and picks where it goes.
- `src/threadline/ThreadlineRouter.ts`: an optional hook, `setPeerRefusedNotice`, called once at each of the three memory-privacy refusals. The refusal result is unchanged; a hook that throws is logged and changes nothing.
- `src/threadline/recordThreadMessage.ts`: the recorder every outbound thread message already passes through keeps, in memory, the session that last wrote to each peer and the machine that authored that leg (`lastOutboundWriter`), capped at 512 peers. A later leg with no named author clears it.
- `src/messaging/NotificationBatcher.ts`: `sendImmediate`, the same immediate send the batcher already does, returning whether the sink accepted it.
- `src/commands/server.ts`: wires the notifier: the last writer only when it was a session on this machine and is running; otherwise the attention hub (Telegram topic, and the Slack attention channel when set up). When no route accepts the notice, a metadata-only degradation is reported.

What a notice holds: the authenticated peer fingerprint (or "an agent whose identity was not verified"; a claimed name is never used), the receipt time and the subject. The message id is used only inside, to notice each message once. The subject is treated as untrusted text: control and text-direction characters removed, whitespace collapsed, double quotes replaced, capped at 120 characters, and a fixed placeholder when it is missing or empty. The body is never read into the notice.

## Decision-point inventory

- Where the notice goes: the session that last wrote to that peer, only when that leg was authored on this machine and the session is running and accepts the message; otherwise the attention hub; when no sink accepts it, a reported degradation. `invariant`: a fixed, conservative order with a terminal hub step and a terminal report; no judgment is needed.
- The memory-privacy refusal itself: unchanged.

## 1. Over-block

Nothing is blocked. The change only adds a notice after a refusal that already happens.

## 2. Under-block

The refusal is not weakened: no new path delivers peer text to any session. A peer could send many refused messages to cause notices. The hub post uses the batcher's immediate send, which skips the batcher's own suppression and rate limit, so the notifier carries its own brake: each message id is noticed once, one sender gets at most 3 notices in a rolling hour (unverified senders share one key, so random message ids do not each count), and the agent at most 20 in all. A held notice is logged once per sender per hour (a hold from the overall cap logs once under one shared key); the refused message stays in the message store. The limit's memory is bounded: expired entries are dropped on every call and a held sender adds no entry. The limits are in memory and reset when the server restarts, which at most allows one more hour's allowance. A relay probe (ping, health) never opens a place, so it is refused on a multi-person agent; it raises no notice, because no message meant for a person was lost (review of #4731, finding 3).

## 3. Level-of-abstraction fit

The hook sits at the three places the router refuses, so every caller (the same-machine route and the network relay) is covered by one change.

## 4. Signal vs authority compliance

The notice is a signal only. It decides nothing and holds no authority over the refusal.

## 4b. Judgment-point check

No judgment point is added; the route order is fixed.

## 5. Interactions

The last-writer map is filled by the existing outbound recorder, so no send path changes. A leg forwarded from another machine is recorded with that machine, so a session here with the same name never receives its notice. The session notice uses the normal same-agent message send. The hub notice uses the immediate send of the batcher, which now reports whether the sink accepted it; nothing else calls the new method.

The catch around the hook in the router carries the silent-fallback marker with its reason: the refusal stands either way, and the notifier reports its own undelivered notices.

The outbound recorder is a declared producer of the canonical inbound thread store, so its contract revision moves from 5 to 6, with the revision marker updated in every producer, consumer and validator file the contract lists. Only the marker lines change in those files; the stored record format does not change.

## 6. External surfaces

A refused peer message now produces one short notice in a running session or the attention hub. No route, setting or stored format changes.

## 7. Multi-machine posture

machine-local-justification: physical-credential-locality. The refusal happens on the machine that received the message, which holds the place sessions and the Telegram hub binding; the notice is raised there. The last-writer map is in memory; after a restart, or when the writer ran on another machine or its machine is unknown, the notice goes to the hub; if the hub takes nothing, a degradation is reported.

## 8. Rollback cost

Revert the change. Nothing is stored; refusals go back to being silent.

## Conclusion

A refusal stays a refusal, and someone now hears that it happened, without the body crossing the privacy line.

## Seen before

- Searched: main on 14 Dec for refused peer messages, sender rejection notices and the memory-privacy refusal sites in the router.
- Found: none found for memory-privacy refusals (searched 15 Dec 2026); a sender-rejection notice exists for unknown senders on the messaging side, and the memory-privacy refusals in the router had no notice of any kind.
- Differs: this covers the memory-privacy refusal of a known peer, which had no notice, and it confirms the hub post was accepted instead of assuming it.

## Second-pass review (if required)

**Reviewer:** Identity and security levels session (non-author), read of the privacy boundary on 14 Dec: held the first cut on three points (a same-named session on this machine could receive a forwarded writer notice, the hub post counted as sent when nothing was posted, and the message id was shown); all three are fixed in this cut.

## Evidence pointers

- `tests/unit/refused-peer-notice.test.ts`: the notice reaches the last writer with fingerprint, time and subject; body and message-id markers never appear on the session or hub route; a session that is not running, a refused or throwing send, and no known writer all fall to the hub; a missing or non-text subject shows the placeholder; an unverified sender gets no writer lookup and no claimed name; one notice per message id; every failure logged and reported with metadata only; subject sanitising; the recorder keeps the writer machine and clears on an authorless leg; a local writer followed by a forwarded writer with the same session name sends the notice to the hub; through the production NotificationBatcher: an accepting sink is true, no topic and no Slack channel is false and reported undelivered, a rejecting sink is false and reported undelivered, Slack alone counts; the per-sender limit with one held-notice log line and the hour rolling over, bounded memory under a flood of distinct senders with expired entries dropped and live counts kept, unverified senders sharing one key, a held notice touching no route and not reported undelivered, the overall limit. `tests/unit/ThreadlineRouter-peer-place.test.ts`: a relay probe is refused exactly as before and raises no notice.
- `tests/unit/ThreadlineRouter-peer-place.test.ts`: at each of the three refusals the result is unchanged, the policy calls are unchanged, and the hook gets only the four fields, never the body; an admitted message raises no notice; a throwing hook changes nothing.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable (a missing notice in server code).
