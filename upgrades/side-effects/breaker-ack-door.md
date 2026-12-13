# Side-Effects Review — a dashboard door for the test-line repair breaker acknowledgement

**Version / slug:** `breaker-ack-door`
**Date:** `2026-12-11`
**Author:** `Gap Fixes Go Live (echo)`, author helper
**Second-pass reviewer:** see the Second-pass review section

**Change class:** correction — corrects: a person-only acknowledgement with no person surface (only a command could send it) — surface: dashboard Machines page, Needs You list, line-steward read route and alarm text

## Summary of the change

Chief 1e8dbaad. The M5's repair breaker tripped during planned installs, and its automatic repair waits for a person's acknowledgement. POST /local-verify/out-of-line/:machineId/ack existed and takes the dashboard PIN person principal, but no dashboard asset called it (Throughput searched main and open PRs).

- `dashboard/console/machines-model.js`, `machines.js`, `console.css`: a card per machine whose breaker is open, or armed (no ack in force, an episode in the flapping window carried `flapping` or `lead-unstable`, and the same counts LineSteward's trip check uses would fire on the next episode, counting that episode). The card gives the machine, a plain reason, since when, a one-line statement of what the tap changes, and one button ("Restart repair" when stopped, "Keep repair running" when armed) using the same PIN flow, headers and session handling as the Development page's "Let it test main again". When a card shows, the headline says the machine needs one tap and its mark turns amber. An unreadable or incomplete read shows "Can't tell whether automatic repair is stopped on any machine right now."
- `dashboard/console/needs-model.js`, `src/server/needsRoutes.ts`, `src/server/ownerNeedsSources.ts`: a `test-line` Needs You source, one item per card, opening the Machines page with that card first.
- `src/localVerify/lineSteward/lineStewardRoutes.ts`: read-only fields on GET /local-verify/skew: `leaseHolder` (the real lead; a former lead keeps a stale copy), `acks` (in force, by and expiresAt), `flappingWindowMs`, `flappingEpisodes`, `ackExpiryMs`.
- `src/localVerify/lineSteward/LineSteward.ts`: the flapping, lead-unstable and permanent-failure alarm bodies point to the Machines page instead of the POST command.
- `src/data/awareness/test-line-repair-acknowledge.md`: the agent sends the owner this page, never a command.

## Decision-point inventory

- Whether the dashboard shows the card (display only; the breaker and the ack are unchanged).

## 1. Over-block

None: nothing new refuses anything.

## 2. Under-block

The Acknowledge button works only on the lead's own dashboard, because the route writes the serving machine's records; on another machine the card names the lead's dashboard. Today the lead is the Studio, the dashboard the owner uses. "Since" counts from when the machine fell behind, because the trip time is not recorded. A machine about to trip for the first time, with no episode carrying a breaker yet, shows no card. Reviewer-noted, existing code: PeerSteward honours the ack on the skew row while the card reads the per-machine ack, so a permanent-failure trip during a machine-level ack with no open row stays hidden until that ack expires (two daily-rung failures within 24 h).

## 3. Level of abstraction

A display over the existing breaker and ack; the rule mirrors the trip check rather than adding a second authority.

## 4. Signal vs authority

Signal only. The ack route and its PIN gate are unchanged.

## 5. Interactions

The new Needs You source is registered in the label, posture and list-treatment maps and the first-screen fixture. The alarm wording change affects only message text.

## 6. External surfaces

The owner's Machines page and Needs You list; five read-only fields on an existing bearer-authenticated route; alarm text.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. When a test machine's automatic repair is about to stop, or has stopped, the Machines page headline gains the line "M5 needs one tap". Directly under the summary chips sits the card. It names what will happen in plain words, says why, then shows the one button, "Keep repair running" (or "Restart repair" when it has stopped), at full label. All of it is visible on arrival at phone and desktop size, above the machine list. The same item appears in the Needs-you list (source test-line).
2. **Zero raw internals as primary content?** Yes. The card says "Automatic repair will stop on M5 the next time it falls behind Studio's version", "It fell behind Studio's version several times today. First fell behind 9 h ago." Machine names come from the existing nickname map, and no ids, counts, enum values, lease holders or UTC stamps are shown. The five new route fields feed the card's wording only.
3. **Destructive actions de-emphasized?** There is no destructive action. The one button is constructive: it lets the repair keep running for 24 hours, using the existing PIN-gated acknowledgement. Nothing on the card stops, deletes or revokes.
4. **Plain language + phone width?** Yes. The labels read the way a person would say them. At 390 x 844 the card stacks in one column with a full-size tap target and no horizontal scroll (shot breaker-ack-door-after-390x844.png). An unreadable read shows "Can’t tell whether automatic repair is stopped on any machine right now." instead of an all-clear.

## 6c. Delight the user (Delight the User standard)

Before, the Machines page said "All 4 machines are answering." even when M5's automatic repair was one slip from stopping, so the page read as all clear. After, the headline adds "M5 needs one tap". An amber-edged card comes first, with a bold one-line headline, two short plain sentences of why and what the tap does, and one large teal button with its whole label. Against each check: clear hierarchy (the headline, then the card, then the list); one obvious next action (the single button, full-size); calm spacing (the card keeps the page's existing spacing and type, with room above the resource note); no internal ids or raw formatting (times read "9 h ago", names are nicknames); polish matched across surfaces (only the dashboard console changes. The iPhone and Android apps embed this same console page, so they get the same card. The Mac app embeds it too). Pairs are taken in the same fixture state (four machines live, M5 armed) at phone 390 x 844 and desktop 1280 x 728.

- Before: upgrades/side-effects/shots/breaker-ack-door-before-390x844.png
- After: upgrades/side-effects/shots/breaker-ack-door-after-390x844.png
- Before: upgrades/side-effects/shots/breaker-ack-door-before-1280x728.png
- After: upgrades/side-effects/shots/breaker-ack-door-after-1280x728.png

## 7. Multi-machine posture

Proxied on read: the card reads the lease holder's skew file and acks through the existing ?scope=pool read. The ack stays machine-local to the lead by design: the route writes the lead's records, and the card says where to act.

## 8. Rollback cost

One revert; no data or state shape changes.

## Second-pass review

**Reviewer:** non-author reviewer subagent, read only, CONCUR 03:36 PT Fri 11 Dec 2026 on tree 083f1aed. Button authentication matches the existing PIN-gated Development-page action; the new fields hold no secrets; the ack filter matches activeAck. Two points were raised and folded in before handover: a "can't tell" note on the Machines page for an unreadable read, and the armed rule tightened to the trip check's counts. The later wording changes (headline, action line and button label) answer the phone-size check, in which a non-author looked only at the screenshot. Nothing was run.

Picture review: a second non-author reviewer subagent, read only, CONCUR 05:36 PT Fri 11 Dec 2026 on breaker-ack-door-before-390x844.png, breaker-ack-door-after-390x844.png, breaker-ack-door-before-1280x728.png and breaker-ack-door-after-1280x728.png. On both After pages the headline "M5 needs one tap.", the card and the "Keep repair running" button are visible before any scrolling, with the whole label. No ids, hashes, internal states or UTC times appear. There is no destructive control. The tap target is about 48 px, with no horizontal overflow at 390. The desktop page reads as well as the phone one. Polish only, not harm: on the phone the button spans about half the card, and "Ask the agent about this" sits close under the chips.

Tests a screen should run: tests/unit/console-machines.test.ts, tests/unit/console-needs-first-screen.test.ts, tests/unit/console-*.test.ts, tests/integration/line-steward-routes.test.ts, tests/unit/line-steward*.test.ts, tests/unit/LineSteward*.test.ts, tests/unit/needs*.test.ts, tests/unit/owner-needs*.test.ts, tests/unit/awareness*.test.ts.
