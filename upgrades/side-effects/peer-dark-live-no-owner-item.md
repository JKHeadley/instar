# Side-Effects Review — while the peer-dark notice is live, a dark peer no longer raises an owner Attention item

**Version / slug:** `peer-dark-live-no-owner-item`
**Date:** `2026-12-13`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: with the peer-dark notice live, a peer agent whose messages sat queued raised an Attention item to the owner (per dark peer, and one for an unreachable relay), although a queued peer is not something the owner can act on and 21 of the 30 past peer-dark alerts were false; this breaks the owner-card rule that an agent-fixable item never reaches the owner (24 Nov) — surface: A2ARedeliverySentinel wiring in the server

## Summary of the change

This is item 8 of the 8 Dec gap-fix fixes car. That car was built and reviewed but never landed, so this rebuilds the item alone on current main.

- `src/commands/server.ts` (one condition, plus two comment lines): `raiseAttention` is passed to `A2ARedeliverySentinel` only when Telegram is wired AND the peer-dark notice is not live (`!(peerDarkCfg.enabled && !peerDarkCfg.dryRun)`). With the notice live, no owner item is raised: not the per-peer item, not the relay-unreachable item, and not the legacy per-message item (which the sentinel already skips while live). The sentinel calls `raiseAttention?.(...)`, so an absent callback is safe.
- What stays: every raise still writes its audit row (`logs/a2a-peer-dark.jsonl`, `kind: 'raised'`), and the sending session still hears "still queued" on its send result. Dry-run is unchanged: it raises nothing on the dark path, and the legacy item still goes out, so there is no silent window.
- `tests/unit/a2a-peer-dark.test.ts`: the harness gains `noOperatorItems`, mirroring the server wiring with the notice live. A new test checks that a dark peer gets one `raised` audit row and no operator item, on two ticks.

## Seen before

Searched: peer dark attention item to owner | dark peer notice false alerts | agent fixable notice reaches owner (seen-before.mjs: chat, memory, handoffs, merged and open changes, failure log)
Found: 2026-11-24 memory feedback_owner_cards_three_rules.md (agent-fixable items never reach the owner); 2026-12-13 ruling the Chief ruling log (helper ruling that named this item); 2026-08-15 chat a conversation (unrelated); 2026-12-13 ruling the Chief ruling log (an unrelated car)
Differs: the 24 Nov rule is what this change applies to one notice source. The 8 Dec fixes car made the same change, but it never landed, so the per-peer and relay items were still live on main. The Chief's 13 Dec ruling asked for exactly this item. No other change removed the owner item.

## Decision-point inventory

- Whether a dark peer reaches the owner: while live, now never (audit row and sender sentence only). Dry-run and off: unchanged.

## UX Impact

The owner stops getting "Messages to <peer> are stuck" and "Agent relay unreachable from this machine" Attention items while the peer-dark notice is live. The sending agent is still told its message is queued, so it can act or retry. Nothing new is shown anywhere.

## 1. Over-block

None: no action is blocked. It only removes an owner notice.

## 2. Under-block

A peer that stays dark for a long time no longer reaches the owner through this path. That is intended: the sending agent owns the retry, and the audit row keeps the record. If a dark peer ever needs the owner, it would come through the agent's own judgement, not an automatic card.

## 3. Level of abstraction

The wiring decides what callback the sentinel gets, which is the narrowest place. The sentinel keeps its own logic unchanged.

## 4. Signal vs authority

Removes an outbound notice; adds no blocking authority.

## 5. Interactions

The legacy per-message escalation already skipped its item while live (`!this.peerDarkLive`), so nothing double-fires and nothing is shadowed. `markEscalated` state and the deterministic item ids are unchanged, so turning the notice back to dry-run resumes the old behaviour.

Audit counts: with no callback, the sentinel still writes audit kind `raised` / `raised-aggregate` and marks the episode or aggregate open. So a count of owner alerts taken from that audit (as the 21-of-30 figure was) will over-count from now on. It is not a hold. Read the audit as "a dark episode opened", not "the owner was told".

## 6. External surfaces

Fewer Attention items to the owner while live. No route, message text or config key changes.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No surface is added. One agent-fixable card source stops reaching the owner.

## 6c. Delight the user (Delight the User standard)

No page, text or layout changes, so there are no screenshots. The owner sees fewer false cards.

## 7. Multi-machine posture

Machine-local by design, as before: each machine's sentinel watches its own queue. The change is the same on every machine.

## 8. Rollback cost

One revert, or set `threadline.peerDarkNotice.dryRun: true` (read at boot) to get the legacy item back. No data migration.

## Second-pass review

**Reviewer:** One Decision Card, an independent session that wrote none of this change, 13 Dec 2026 12:32 PT: CONCUR, owner-card read on d1c25f37, no real harm. With the notice live, raiseAttention is undefined, so all three sentinel uses no-op (the legacy escalation is already skipped while live; raiseEpisode and raiseAggregate use ?.). Dry-run returns before any raise, so it is unchanged. The sender's 'still queued' sentence is on the sendAuto path, which is untouched. Nit recorded under Interactions (audit counts). It asked that the tsc screen over server.ts (TS2563) be treated as the check that matters.
