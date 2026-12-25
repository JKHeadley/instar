# Side-Effects Review — A link that names two work cards says so

**Version / slug:** `work-link-two-cards`

**Change class:** correction — corrects: observed: on 24 December 2026 a Work page link naming two different cards opened the first one and said nothing about the second — surface: dashboard Work page

- Harm and count: a link naming two different cards opened the first silently, so a person could act on a card nobody meant. Reproduced on 24 December 2026; how often it happens to people was not counted.
- Smallest change: the page counts the different cards a link names, and with two or more it opens none and lets the person choose.
- Left out: reading unknown cards to show their titles, checking links where they are written, and conflicts between other parts of an address.

## What this composition holds

| Part | What it does |
|---|---|
| dashboard/console/work-model.js | reads every card a link names; a single card only when they agree |
| dashboard/console/work.js | the box with the choices |
| dashboard/console/console.css | its spacing and 44 pixel buttons |
| src/data/awareness/agent-links.md | one sentence: one link per card |
| tests/unit/console-work-model.test.ts, tests/unit/console-work-slice2.test.ts | the reading rule and the shipped page |

## Decision points
One: does the link name one card or several? The same card twice counts as one. A reference that is not well formed still counts as a different one, because nobody can say which was meant.

## Self-action
unbounded-self-action: none. Nothing is opened, sent or repeated by itself.

## Signal vs authority
No authority added (docs/signal-vs-authority.md). The page stops guessing and gives the choice to the person.

## Interactions
The conflicting link stays in the address, so a refresh of the page still shows the message, and shows it once. Pressing a choice replaces the address with a normal link to one card, which opens as it always did. Every card the link names gets its choice.

## External surfaces
No route, request or stored data. Titles come from the board the person is already reading and are written as text. A reference that is not on the board is not looked up until it is chosen, and the server then decides as usual whether this person may read it.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The person followed a link, so the choice it needs stands first, with the board below.
2. **Zero raw internals as primary content?** Yes. Cards are shown by title, or by their place in the link; never by id.
3. **Destructive actions de-emphasized?** Not applicable: the buttons only open a card.
4. **Plain language and phone width?** Yes. At 390 pixels the buttons are 44 pixels tall and nothing runs off the side.

## 6c. Delight the user (Delight the User standard)

The person is told what is wrong with the link and can still get to the right card with one press. The pictures show the shipped page code with made-up cards at 390 by 844 in Chromium on 24 December 2026. They do not show a live dashboard or a physical phone. Both follow the same link.

Before: upgrades/side-effects/shots/work-link-two-cards/before-390.png

![Before](shots/work-link-two-cards/before-390.png)

After: upgrades/side-effects/shots/work-link-two-cards/after-390.png

![After](shots/work-link-two-cards/after-390.png)

## Multi-machine posture
No state.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the repository history and pull requests for work card links that name two cards
- **Found:** none found

## Constitution check

One completed run on 24 December 2026, 112 standards, one finding: a limit of five choices had no reason behind it. The limit was removed after that run.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 24 December 2026.

**Pictures reviewed (Ladder Operations):** before-390.png: the link opens "Choose the launch date" and says nothing about a second card. after-390.png: no card is open; a box on top says "This link names 2 different cards." with one button for each title, and the board stands below.
