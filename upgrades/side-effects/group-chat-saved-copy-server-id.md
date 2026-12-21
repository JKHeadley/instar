# Side-Effects Review — Group: the chat page's saved copy carries the server's message id

**Version / slug:** `group-chat-saved-copy-server-id`

**Change class:** correction — corrects: observed: on 20 December 2026 a message sent from the dashboard's chat page could be painted twice, the page's saved copy beside the server's row, whenever the server's row carried no browser mark, and the page's same-words rule could hide a different send of the same words (Operations' replays at the paint call) — surface: dashboard Chats page

## What this composition holds

| Part | Record | Screen |
|---|---|---|
| dashboard/console/browser-device.js, dashboard/console/chats.js, tests/unit/console-chats-page.test.ts, upgrades/side-effects/shots/chat-saved-copy-server-id/held-before-390.png, upgrades/side-effects/shots/chat-saved-copy-server-id/held-after-390.png | chat-saved-copy-server-id.md | the chat page tests and every test that loads these two files |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: a display id computed per saved copy.

## Signal vs authority
No authority added.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes, unchanged: the composer and the message list are where they were. This change decides only whether a sent message's saved copy and the server's copy of it are drawn as one bubble or two.
2. **Zero raw internals as primary content?** Yes. The new id is held on the saved copy's in-memory record for one display rule; it is never shown and never written into the page.
3. **Destructive actions de-emphasized?** Not applicable: no action is added, moved or removed. Pins and message actions still refuse a saved copy (pinIdOf and actionsFor skip 'local:' bubbles).
4. **Plain language + phone width?** Yes, unchanged: no label, style or layout changes.

## 6c. Delight the user (Delight the User standard)

What the person sees changes in one way: a message they send shows as one bubble while the agent confirms it, instead of two for a moment when the server's copy came back without the browser mark. And a second send of the same words now shows as its own bubble at once instead of disappearing until its own copy arrives. Layout, labels, styles and actions are unchanged. Against each check: (1) the hierarchy is unchanged and the list no longer repeats the newest message; (2) the next action, the composer, is unchanged; (3) spacing and type are unchanged, and one bubble per message is calmer; (4) no id is shown, since the id is an attribute only; (5) the console is shared by the dashboard and the apps that embed it, so all get the same behaviour.

Both pictures are the same page in the same state, held at the same moment: an app conversation at phone width (390 wide), a message sent, the server's copy back without the browser mark, and the send's answer not yet in. Before is main at 79c3cf5c, with two bubbles for the one message. After is this change, with one. How they were made, labelled as what they are: a faithful render of the page's held DOM, not a photograph of a live dashboard. A node script (capture-held.mjs, sha256 prefix cf37fc7e, kept with this change's handoff files) loaded the console's own code from each tree into jsdom, with the page test's own fake IndexedDB and lock model. The fake server held fixture data only: an app conversation 'Weekend plans', one agent message, and the send's server row WITHOUT the browser mark. The script typed and sent 'See you at the station at six', held the send's POST answer, and waited until the server's row was painted. It then saved the page's HTML with the console's real console.css, and Playwright's headless Chromium shell rendered it at 390x844 on 20 December 2026. Nothing was edited by hand. The state at the moment of capture, read from the page itself: main {posts 1, bubbles for the message 2, saved copies 1}; this change {posts 1, bubbles 1, saved copies 0}. The 'Could not check' notices appear in both pictures because the fixture server answers only the chat routes.

- Before: upgrades/side-effects/shots/chat-saved-copy-server-id/held-before-390.png
- After: upgrades/side-effects/shots/chat-saved-copy-server-id/held-after-390.png

## Multi-machine posture
No state.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the Studio verify records for console-chats-page failures
- **Found:** 3 failures on the Studio (22 Nov 2026 twice, 14 Dec 2026)
- **Differs:** the saved copy is matched by the server's own message id, and only by it

## Second-pass review

**Reviewer:** Ladder Operations (non-author). The answer on this commit is recorded in the pull request's description.

**Pictures reviewed (Ladder Operations' review):** In held-before-390.png the same send appears twice, saved and delivered. In held-after-390.png only the delivered bubble remains. Both are held DOM fixture renders at 390 by 844.
