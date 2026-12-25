# Side-Effects Review — Copy the link to one work card

**Version / slug:** `work-card-copy-link`

**Change class:** capability — ladder: not applicable: a button on an existing page that only copies an address has no staged switch

- Harm and count: every card opened by its link loses its address. The page removes it once the card is open (seen on 24 December 2026), and an opened card offered no web link. How often people were stopped by this was not counted.
- Smallest change: one button on the opened card that copies the address of that card, with the link shown when copying is blocked.
- Left out: keeping the card in the address bar (following the same link twice would stop working), a share sheet, a button on the board's rows, and a removed card.

## What this composition holds

| Part | What it does |
|---|---|
| dashboard/console/work-app-link.js | builds the card's web address and the Copy link control |
| dashboard/console/work.js | puts it beside Open in Instar on an opened card |
| dashboard/console/console.css | one row for both links, 44 pixels tall |
| src/data/awareness/agent-work-cards.md | one sentence, so an agent can tell a person about the button |
| tests/unit/console-work-slice2.test.ts | two cases on the shipped page |

## Decision points
None. The button copies text. It approves, sends and changes nothing.

## Self-action
unbounded-self-action: none. Copying happens only on a press.

## Signal vs authority
No authority added (docs/signal-vs-authority.md). A link is not a permission: the dashboard still asks whoever opens it to unlock it.

## Interactions
The page still removes the card from its address, so following the same link again still opens it. The link has the form that Home and Needs you already use. A card reference that is not a well-formed card id gives no button.

## External surfaces
No route, request or stored data. The copied address holds the dashboard's address and the card's id, and none of the page's other address parts, so nothing private that stood there is copied along.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The card's own decision keeps the only filled button; Copy link is a quiet outlined one.
2. **Zero raw internals as primary content?** Yes. The address is shown only when the browser blocks copying, because then it is what the person needs.
3. **Destructive actions de-emphasized?** Not applicable: none added.
4. **Plain language and phone width?** Yes. At 390 pixels both links fit on one row, are 44 pixels tall, and nothing runs off the side.

## 6c. Delight the user (Delight the User standard)

The person can keep or share the exact card they are reading with one press, and is told what the link does. The pictures show the shipped page code with made-up cards at 390 by 844 in Chromium on 24 December 2026. They do not show a live dashboard or a physical phone.

Before: upgrades/side-effects/shots/work-card-copy-link/before-390.png

![Before](shots/work-card-copy-link/before-390.png)

After: upgrades/side-effects/shots/work-card-copy-link/after-390.png

![Copied](shots/work-card-copy-link/after-390.png)

![Copying blocked](shots/work-card-copy-link/after-copy-blocked-390.png)

## Multi-machine posture
No state. The link points to the dashboard address it was copied from. A link copied on a local address opens only where that address can be reached.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the repository history and pull requests for a copy or share control on work cards
- **Found:** none found

## Constitution check

One completed run on 24 December 2026, 112 standards, one finding: the awareness text was missing. One sentence was added to src/data/awareness/agent-work-cards.md after that run.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 24 December 2026.

**Pictures reviewed (Ladder Operations):** before-390.png shows the card with Open in Instar alone. after-390.png shows the opened card with Open in Instar and Copy link side by side, equally bright, and below them the Copied sentence; the filled button is still the decision's Done. after-copy-blocked-390.png shows the same card with the address in a box, selected, and the sentence that copying is blocked; nothing runs off the side.
