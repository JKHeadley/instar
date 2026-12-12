# Side-Effects Review — test-line repairs carry on after a flapping or lead-unstable trip (tell-after)

**Version / slug:** `line-steward-tell-after`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: observed: test-line repairs stopped until a person tapped the dashboard button after a flapping or lead-unstable trip — surface: Line Steward trip handling, its notice text, and the Machines page breaker card

## Summary of the change

Chief ee2bd068 (11 Dec 23:30 PT), under Justin's rule of 28 Nov that machines must not drop out for easy fixes and must repair themselves at once, and his 16:46 11 Dec decision (full access unless it costs money): a test-line repair must not wait for a person's tap.

- `src/localVerify/lineSteward/LineSteward.ts`: in both trip blocks (lead-unstable, flapping), right after `setSkewBreaker`, the existing `ack(peer, 'line-steward-auto')` is called. That writes the 24 h machine-level ack, which also clears the row's breaker, so PeerSteward's `breaker && !acked` check no longer blocks the repair. The notice text now says repairs continue, that this is recorded, and that nothing needs a tap. The permanent-failure breaker is unchanged.
- `dashboard/console/machines-model.js` / `machines.js`: the "armed" (about to stop) card is removed, because that stop no longer happens. A stopped repair (permanent-failure, or a breaker set by an older lead build) still shows "Automatic repair is stopped on <machine>" with "Restart repair". The card no longer needs the window and episode-limit fields, only the acks.
- `src/data/awareness/test-line-repair-acknowledge.md` describes the new behaviour.

## Decision-point inventory

- The flapping / lead-unstable trip: it still trips and still notifies, but it no longer blocks the repair (tell-after).
- permanent-failure: unchanged, still blocks until a person acks.

## 1. Over-block

The change removes a block. Nothing new is refused.

## 2. Under-block

A machine that truly keeps flapping now keeps being repaired. That is bounded by the unchanged retry rungs (60 min, 4 h, then daily) and by the failure budget, after which permanent-failure stops it. The auto-ack is the same ack a person writes, so for its 24 h that machine's out-of-line reminders (2 h, 6 h, daily) are quiet and its closed out-of-line episode history is cleared (lineState setAck). The first 30-minute alarm for a new reason, the "repair failed twice" alarm and the permanent-failure alarm are not gated on an ack and still fire. So a machine that flaps and then stays out is still reported once, and again if repairs fail; only the repeat reminders wait for the day. This was accepted as the bounded cost of tell-after.

## 3. Level of abstraction

The trip site in the lead, where the block is created. No new mechanism; it reuses the existing ack.

## 4. Signal vs authority

It turns a brittle count-based authority (stop all repair) into a signal (one notice). The authority that remains, permanent-failure, is the one whose condition is a real finding.

## 5. Interactions

If both trips fire in one tick, the first one's ack makes the second skip (it needs no active ack), so one notice. Car F's ack route and button are unchanged and still work as a manual ack.

## 6. External surfaces

The notice text, the Machines page (no armed card), and the Needs-you list (no test-line item for an armed machine).

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The page now leads with the machines when nothing needs a person. When a repair is truly stopped, the stopped card with its one "Restart repair" button is still first, unchanged from car F.
2. **Zero raw internals as primary content?** Yes. Nothing new is shown. The removed card's wording is gone, and the remaining card uses the same plain sentences and nicknames.
3. **Destructive actions de-emphasized?** There is no destructive action. The only button restarts a repair.
4. **Plain language + phone width?** Yes. At 390 x 844 the page reads "All 4 machines are answering." with no false "needs one tap" headline (shot line-steward-tell-after-after-390x844.png).

## 6c. Delight the user (Delight the User standard)

Before, in the fixture where M5 had tripped the flapping check earlier that day, the page headline added "M5 needs one tap" and an amber card said "Automatic repair will stop on M5 the next time it falls behind Studio's version" with a "Keep repair running" button. After this change that tap is never needed, so the same page reads calmly: the headline "All 4 machines are answering.", the status chips, then the machine list. Against each check: the hierarchy is clear (the headline, then the machines); there is no false next action; spacing and type are the page's own; there are no ids or raw formatting; the surface is matched (the iPhone, Android and Mac apps embed this same console page). Both pairs use the same fixture state (four machines live, M5 with three flapping episodes today) at phone 390 x 844 and desktop 1280 x 728; the Before pictures are car F's After pictures of that state.

- Before: upgrades/side-effects/shots/breaker-ack-door-after-390x844.png
- After: upgrades/side-effects/shots/line-steward-tell-after-after-390x844.png
- Before: upgrades/side-effects/shots/breaker-ack-door-after-1280x728.png
- After: upgrades/side-effects/shots/line-steward-tell-after-after-1280x728.png

## 7. Multi-machine posture

Machine-local by design, as before: the lead (lease holder) trips and acks, and every peer reads the lead's row. A lead on an older build keeps the old stop until it is updated, and the stopped card still covers that case.

## 8. Rollback cost

One revert. Acks written meanwhile expire within 24 h on their own.

## Second-pass review

**Reviewer:** echo-small-failures-big-delays (non-author, read only), CONCUR 23:41 PT Fri 11 Dec 2026 on staged tree eafc8092 (the same src change; this line and section 2 are paper). No fast repair loop: PeerSteward still enforces the failure budget and the 60 min / 4 h / daily spacing, and the ack resets only the flapping count. The notices say plainly that repairs continue. The first out-of-line alarm and the repair-failed alarm still fire. Nothing is lost: the permanent-failure "Restart repair" card stays. Pictures looked at: breaker-ack-door-after-390x844.png (Before: the M5 "will stop" card), line-steward-tell-after-after-390x844.png (After: "All 4 machines are answering", no card), breaker-ack-door-after-1280x728.png and line-steward-tell-after-after-1280x728.png (the same at desktop width). Correct. The tests were written by a helper (echo-fb-gf-linesteward-tests) and the author; nothing was run.

Residual, recorded rather than fixed (no named harm): PeerSteward reads `breaker && !acked` from the row's ack, so a permanent-failure trip on the same episode within 24 h of an auto-ack lets the peer make at most one more daily attempt before the stop holds.

Tests a screen should run: tests/unit/line-steward-lead.test.ts, tests/unit/line-steward-peer.test.ts, tests/unit/line-steward-fence-store.test.ts, tests/unit/line-steward-verifier-advert.test.ts, tests/unit/console-machines.test.ts, tests/unit/console-needs-first-screen.test.ts, tests/unit/console-*.test.ts, tests/integration/line-steward-routes.test.ts, tests/unit/needs*.test.ts, tests/unit/awareness*.test.ts.
