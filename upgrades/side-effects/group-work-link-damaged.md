# Side-Effects Review — A damaged card link says so

**Version / slug:** `work-link-damaged`

**Change class:** correction — corrects: observed: on 24 December 2026 a Work card link that was cut off or had one character too many opened the plain board and said nothing — surface: dashboard Work page

- Harm and count: a damaged card link opened the plain board silently, so a person did not learn that the card they were sent was not opened. Reproduced on 24 December 2026 in 4 of 4 damaged forms; how often it happens to people was not counted.
- Smallest change: one line of text above the board when the link's only card reference is not whole.
- Left out: opening the card when only a full stop or bracket was added to a whole reference (suggested in review; a separate change), guessing the card from any other damaged reference, and the same case for conversation links.

## What this composition holds

| Part | What it does |
|---|---|
| dashboard/console/work-model.js | recognises a single card reference that is not whole |
| dashboard/console/work.js | shows the line |
| src/data/awareness/agent-links.md | one sentence: leave a space after a card link |
| tests/unit/console-work-model.test.ts, tests/unit/console-work-slice2.test.ts | the reading rule and the shipped page |

## Decision points
One: is the only card reference in the link a whole one? A link that names two different cards is not this case.

## Self-action
unbounded-self-action: none. The line is drawn with the page and does nothing.

## Signal vs authority
No authority added (docs/signal-vs-authority.md). Nothing is blocked: the board stands below the line as before.

## Interactions
The damaged link stays in the address, so a refresh shows the line again, once. Opening a whole link, or any other page, removes it. The message for a card that no longer exists is unchanged.

## External surfaces
No route, request or stored data. The damaged reference itself is not shown.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The person came for one card, so the answer about that card stands first and the board follows.
2. **Zero raw internals as primary content?** Yes. No reference or code is shown.
3. **Destructive actions de-emphasized?** Not applicable: no action is added.
4. **Plain language and phone width?** Yes. At 390 pixels the line wraps and nothing runs off the side.

## 6c. Delight the user (Delight the User standard)

The person learns at once why the card did not open and what to do. The line uses the quiet look the page already has for such messages. The pictures show the shipped page code with made-up cards at 390 by 844 in Chromium on 24 December 2026, not a live dashboard or a physical phone. Both follow the same cut-off link.

Before: upgrades/side-effects/shots/work-link-damaged/before-390.png

![Before](shots/work-link-damaged/before-390.png)

After: upgrades/side-effects/shots/work-link-damaged/after-390.png

![After](shots/work-link-damaged/after-390.png)

## Multi-machine posture
No state.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the repository history and pull requests for damaged or cut-off work card links
- **Found:** none found

## Constitution check

One completed run on 24 December 2026, 112 standards, one finding: the pictures are not proof on the live dashboard. That proof is possible only after the change is installed: then a damaged link is opened on the live dashboard. It has not been done yet.

After that run one word changed: the first wording pointed at a place on the page, which `tests/unit/console-needs-first-screen.test.ts` forbids in console text. The line now names the board only, and the after picture was retaken.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 24 December 2026.

**Pictures reviewed (Ladder Operations):** before-390.png: the plain board "2 cards are waiting on you.", nothing about a link. after-390.png: the same board, above it one quiet dashed box with the message; nothing runs off the side.
