# Side-Effects Review — expired pairing invites stop asking the owner to Finish

**Version / slug:** `needs-stale-pairing-finish`
**Date:** `2026-12-04`
**Author:** `echo (echo-needs-you-only-real-asks)`
**Second-pass reviewer:** `fresh reviewer subagent (screens changed)`
**Change class:** `Change class: correction — corrects: topic:153316#154112 — surface: an expired pairing invite's Finish card no longer sits on the owner's Needs-you list and Agents page`

## Summary of the change

`dashboard/console/agents-model.js` `finishPrompts(invites, now)` and `dashboard/pairing.js` `finishPrompts(invites, now)` now leave out a used, undecided invite whose recipient finish window has closed: `now > exp + FINISH_GRACE_MS` (24 h, the same value as threadline-core's `FINISH_GRACE_MS`). `pairingModel` passes its `now`. In `pairing.js`, `pendingCount` and `renderPending` pass the clock through, and the controller passes its injected `now()`. The Needs-you `agents` source (`dashboard/console/needs-model.js`) builds its rows from `waitingCards(pairingModel(...))`, so the stale row leaves Needs you, the Agents page and the pairing panel's badge together. An expiry that does not parse is never treated as past, so the card still shows. No server code, route, store or invite record changes. Tests: `tests/unit/console-agents.test.ts` and `tests/unit/dashboard-pairing-panel.test.ts` (past window, exactly at the edge, unreadable expiry, badge count, rendered panel).

## Decision-point inventory

- `finishPrompts` (both copies) — modify — which used invites still ask the owner for Finish. It is a presentation filter, with no authority over the invite.

---

## 1. Over-block

Could a real ask be hidden? Only if the other side would still accept a Finish after `exp + 24 h`. threadline-core's recipient refuses a Finish past `FINISH_GRACE_MS` after expiry (the pairing session confirmed this from the protocol code on 4 Dec). The inviter-side `approveFinish` does not enforce it, so tapping Finish could record a local success for an exchange the peer has dropped. Hiding the card avoids that misleading success. If threadline-core ever lengthens the grace, the dashboard constant must follow. That risk is named in section 5.

## 2. Under-block

A Finish card inside the window for a peer that has already gone away still shows. That is correct, because it can still complete. Recovering the expired record itself (repair or reissue) stays with the pairing recovery work in topic 153256, and this change does not attempt it.

## 3. Level-of-abstraction fit

The rule lives where the card is built. The server's invite list stays the full record (the pairing session asked for it to stay unchanged), and every surface that turns invites into owner asks goes through these two `finishPrompts` functions. A server-side `finishable` flag would be a wider change to a store the pairing session owns.

## 4. Signal vs authority compliance

- [x] No — this change has no block/allow surface.

It decides which cards a page shows. It never rejects, revokes or finishes an invite.

## 4b. Judgment-point check

No new static heuristic at a competing-signals decision point. The window is a protocol invariant (the recipient's finish deadline), not a judgment.

## 5. Interactions

- **Shadowing:** the Needs-you owner-admission filter sees the `agents` source's rows after this. One fewer row reaches it, and nothing else in its logic changes.
- **Double-fire:** none. The Telegram Finish button, which is sent at accept time, is not touched.
- **Races:** none. Pure functions over the fetched invite list and the clock.
- **Coupling:** the 24 h value is duplicated from threadline-core's `FINISH_GRACE_MS`, because the dashboard is browser code and cannot import the server package. Both copies carry a comment naming the source.

## 6. External surfaces

The owner's dashboard Agents page, the pairing panel and its badge, and the Needs-you list (dashboard, and phones that read the same `/needs`) stop showing expired Finish cards. No other agents, external systems or stored state are affected. Operator actions: none added. Finish and Not them stay as they were for live invites.

## 6b. Operator-surface quality

1. **Leads with the primary action?** Yes. Live asks keep their Approve or Finish button first. Only a card whose action could not work is gone.
2. **Zero raw internals as primary content?** Yes, unchanged. Cards show agent and owner names only.
3. **Destructive actions de-emphasized?** Unchanged: Not them and Decline stay quieter than the primary button.
4. **Plain language + phone width?** Checked at 390 wide in both screenshots below.

## 6c. Delight the user

Before, the owner's "Waiting for you" panel showed a live pairing request and, under it, a Finish card for an invite that had expired days earlier. The second card asked for a tap that could do nothing, which reads as clutter and as a false ask. After, the panel shows only the live request. (1) Hierarchy: the one real ask is now alone and first. (2) One obvious action: Approve, full width. (3) Spacing is unchanged and calmer with one card. (4) No ids or raw values on either picture. (5) Surfaces: the dashboard pairing panel and the console Agents page change here. The Mac, iPhone and Android apps read the same `/needs` list and embed the console, so they should lose the same stale row with no app change. I have not checked this in the apps themselves, and the Apple app session checks its screens at the Needs-you switch-on. Both pictures are at phone width (390 x 844), with the same fixture: one live pending accept (Wren / Dana) and one invite accepted by Scout / Carl that expired on 2 Dec, rendered at 4 Dec 10:55 UTC.

- Before: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/needs-you-finish/shots/pairing-old-390.png
- After: /Users/dabombstudio/.instar/agents/echo/.instar/state/handoffs/needs-you-finish/shots/pairing-new-390.png

## 7. Multi-machine posture

Proxied-on-read, unchanged. The invite list is read from the machine that holds the relay, and the filter runs in the page on whatever machine serves it, using the browser's clock. It emits no notices, holds no durable state, and generates no URLs. Status surfaces: none changed.

## 8. Rollback cost

Pure code change: revert and ship a patch. No persistent state. During a rollback, the expired card would reappear exactly as before.

## Conclusion

A small presentation correction that removes a non-working owner ask from Needs you and the Agents page, leaving the invite record untouched as the pairing recovery owner asked. Clear to ship after tests and the second pass.

## Second-pass review (if required)

**Reviewer:** fresh general-purpose reviewer subagent (2026-12-04 02:57 PST), read-only, given the code and not this review's conclusions.
**Independent read of the artifact: concur**

The filter matches threadline-core flow.js:311 (`now > Date.parse(exp) + FINISH_GRACE_MS`, 24 h at flow.js:35) on field, units, direction and edge. The reviewer grepped dashboard/, src/ and tests/ for every caller of `finishPrompts`, `pendingCount` and `renderPending`, and each one passes a clock or relies on a fixed one. The two older pairing-panel assertions now pass a fixed `NOW`. The change class is right. The reviewer looked at both pictures: pairing-old-390.png (Wren/Dana Approve card plus Scout/Carl Finish card) and pairing-new-390.png (Wren/Dana card only), both 390 wide. Its one note was that the apps claim in 6c was unverified, and 6c now says so.

## Evidence pointers

- Live Studio, 4 Dec 02:47 PST: the replay listed `need:agent:finish:5128366f…` as one of two rows kept in v2. Its invite expired 2026-12-02T23:04:06Z, and its recipient window closed 2026-12-03T23:04:06Z.
- Pairing recovery owner's confirmation and record: `.instar/state/handoffs/bugs/153256-paired-agent-recognition/invite-5128366f-current-status-20261204.md`.
