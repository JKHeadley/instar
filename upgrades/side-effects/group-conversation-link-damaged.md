# Side-Effects Review — A damaged conversation link says so

**Version / slug:** `conversation-link-damaged`

**Change class:** correction — corrects: observed: on 24 December 2026 a conversation link that was cut off opened the plain list of conversations on a phone-wide page and said nothing — surface: dashboard Conversations page

- Harm and count: a damaged conversation link showed the plain list silently, so a person did not learn that the conversation they were sent was not opened. Reproduced on 24 December 2026; how often it happens to people was not counted.
- Smallest change: one line of text above the list when the link names a conversation by a reference that is not whole.
- Left out: guessing the conversation, a shortened Telegram number (it cannot be told from a whole one), and an awareness entry (nothing for the agent to call; the release note tells it).

## What this composition holds

| Part | What it does |
|---|---|
| dashboard/console/chats-model.js | recognises a conversation reference that is not whole |
| dashboard/console/chats.js | shows and hides the line |
| tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts | the reading rule and the shipped page |

## Decision points
One: does the link carry a conversation reference that the page's existing reader refuses? The reader itself is unchanged.

## Self-action
unbounded-self-action: none. The line is drawn with the page and does nothing.

## Signal vs authority
No authority added (docs/signal-vs-authority.md). Nothing is blocked: the list works below the line as before.

## Interactions
The line is set each time the page reads its address, so it appears once and goes away with the next whole link or with no link. An open conversation closes when a damaged link is followed, as before. The messages about an original message that cannot be found are unchanged.

## External surfaces
No route, request or stored data. The damaged reference itself is not shown.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. The person came for one conversation, so the answer about it stands first and the list follows.
2. **Zero raw internals as primary content?** Yes. No reference or code is shown.
3. **Destructive actions de-emphasized?** Not applicable: no action is added.
4. **Plain language and phone width?** Yes. At 390 pixels the line wraps and nothing runs off the side.

## 6c. Delight the user (Delight the User standard)

The person learns at once why the conversation did not open and what to do. The line uses the quiet look the console already has for such messages. The pictures show the shipped console code with made-up conversations at 390 by 844 in Chromium on 24 December 2026, not a live dashboard or a physical phone. Both follow the same cut-off link. "Could not check what needs you" appears in both because the made-up server answers only the conversation reads.

Before: upgrades/side-effects/shots/conversation-link-damaged/before-390.png

![Before](shots/conversation-link-damaged/before-390.png)

After: upgrades/side-effects/shots/conversation-link-damaged/after-390.png

![After](shots/conversation-link-damaged/after-390.png)

## Multi-machine posture
No state.

## Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the repository history and pull requests for damaged or cut-off conversation links
- **Found:** none found

## Constitution check

One completed run on 24 December 2026, 112 standards, one finding: the pictures are not proof on the live dashboard. That proof is possible only after the change is installed: then a damaged link is opened on the live dashboard. It has not been done yet.

After that run one word changed: the first wording pointed at a place on the page, which `tests/unit/console-needs-first-screen.test.ts` forbids in console text. The line now names the list only, and the after picture was retaken.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code pass on 24 December 2026.

**Pictures reviewed (Ladder Operations):** before-390.png: the plain list of two conversations, nothing about a link. after-390.png: the same list, above the heading one quiet dashed box with the message; nothing runs off the side.
