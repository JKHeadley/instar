# Side-Effects Review — Group: web chat message actions and keep-place scrolling (carries #3881)

**Version / slug:** `group-web-chat-followups`

**Change class:** capability — ladder: not applicable: no config flag, the message actions appear only when the server publishes the messageActions capability and the reading-position fix is plain console behaviour

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Web conversation message actions: quoted Reply, React and Forward in the web chat menu, shown only when the server publishes the messageActions capability (dashboard chat page, model and its tests) | web-message-actions.md | the touched tests and importers through Turns; receipt named in the description |
| Keep the reader's place: the chat list keeps its scroll position while new rows arrive above or below | chat-scroll-follow.md | same screen |
| Integration of the two on current main: incoming rows keep the pre-render scroll check, signed reply previews refresh after rendering, preview-only repaints are not new messages; the refresh on main dc108dfd resolves six conflict hunks (record section "Refresh on current main (2026-12-19)") | web-chat-followups.md | same screen |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review of the conflict resolution (Ladder Operations, passed), then a focused screen.

## Self-action
unbounded-self-action: none; the dashboard reacts to the reader and to server rows only.

## Signal vs authority
No new authority. The actions appear only when the server publishes the capability; the server keeps every permission check.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

1. **Leads with the primary action?** Yes. Reading the conversation stays the primary content. When a message arrives while the reader is scrolled up, the one new control is a native New messages button with a 44 CSS-pixel target; activating it clears the button and takes the reader to the end, and keyboard activation moves focus to the message log. Reply, React and Forward sit in the existing message options sheet beside Pin, and appear only when the server publishes the capability.
2. **Zero raw internals as primary content?** Yes. Route, message and request identifiers stay internal. Quoted previews, forward destinations and every dynamic label are written as text nodes in plain words.
3. **Destructive actions de-emphasized?** Nothing destructive is added. Forward lists only eligible destinations and sends nothing until the reader chooses one; a quoted reply keeps the draft and sends nothing by itself.
4. **Plain language + phone width?** Yes. The labels are New messages, Reply, React and Forward. Uncertain results and refusals stay visible in plain words in the action sheet. Chromium checks at 390 and 1280 pixels cover keeping the reading position, the New messages button and following while caught up.

## 6c. Delight the user

Yes, for the one screen this change visibly touches: the open conversation on the chat page. Before, a reader who had scrolled up a little to reread something was pulled down to the newest message whenever a reply arrived, and lost their place. Now their place holds, and one calm New messages button appears just above the message box. It is the only new control and the obvious next action: one tap returns to the end and the button clears. No ids or raw formatting appear. The spacing and type are the console's existing ones, and the same layout holds at phone width and on the desktop page. Reply, React and Forward add no visible change today, because they stay hidden until a server publishes that capability.

The pictures show the same made-up conversation, scrolled up 50 pixels, after one new reply arrives. Before, the page has jumped to the newest replies. After, the reader's place is kept and the New messages button shows.

- Before: docs/specs/images/web-chat-keep-place-before-390.png
- After: docs/specs/images/web-chat-keep-place-after-390.png
- Before: docs/specs/images/web-chat-keep-place-before-1280.png
- After: docs/specs/images/web-chat-keep-place-after-1280.png

## Multi-machine posture
Dashboard page behaviour; no machine state.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** the three member records and the original PR #3881 for an earlier fault in chat scrolling or message actions
- **Found:** none found
- **Differs:** not applicable; this is a capability

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19: verified the six conflict resolutions, the three report digests, 619 unit and 11 integration passes, and the sole real-Chrome Target.setAutoAttach timeout (ebd51721). Their stated limit: no issue until a full screen is green; one full rerun with an isolated browser is ordered.

Picture review of the four 6c screenshots, in Ladder Operations' own words (it inspected all four images, verified their hashes and read both capture state files):

**Reviewer:** Ladder Operations (independent), 19 Dec 2026. I concur with the keep-place change at both widths.

In web-chat-keep-place-before-390.png the phone view jumped 151 pixels to the newest reply. In web-chat-keep-place-after-390.png the reading position stayed at 2411 pixels and the New messages button sits above the composer without covering the conversation. In web-chat-keep-place-before-1280.png the desktop view also jumped 151 pixels to the end. In web-chat-keep-place-after-1280.png the reading position stayed at 2572 pixels and the same button is clearly visible above the composer.

This covers the 50-pixel case only. Reply, React and Forward stay hidden until a server publishes the capability, so the pictures do not show them.
