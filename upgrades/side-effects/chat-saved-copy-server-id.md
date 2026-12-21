# Side-Effects Review — The Chat Page's Saved Copy Carries the Server's Message Id

**Version / slug:** chat-saved-copy-server-id
**Date:** 2026-12-20
**Author:** Echo, Small Failures (on the Chief of Staff, 0977dc85)
**Second-pass reviewer:** Ladder Operations (see below)
**Change class:** correction — corrects: observed: on 20 December 2026 a message sent from the dashboard's chat page could be painted twice, the page's saved copy beside the server's row, whenever the server's row carried no browser mark, and the page's same-words rule could hide a different send of the same words (Operations' replays at the paint call) — surface: dashboard Chats page

## Summary of the change

- dashboard/console/browser-device.js adds sha256HexSync(text), a synchronous SHA-256 (FIPS 180-4) of a UTF-8 string, and appMessageIdFor(deviceId, requestId) = 'msg-' + the first 32 hex characters of sha256(deviceId NUL requestId). That is the id POST /mobile/chat/app/:key gives the message: derivedEventId('msg', seed), src/server/mobileConversationRoutes.ts:1007-1008 and src/core/appConversationText.ts. It is synchronous so the saved copy carries the id from its FIRST paint: an asynchronous digest left a window in which the server's row could be painted beside the copy.
- dashboard/console/chats.js, syncPending: in an app conversation each saved copy ('local:<requestId>') carries that id in a field of its own, appCopyMessageId, computed from the outbox entry's own signing device (actor.deviceId) and request id. Its messageId stays null, as on main, so delivery events, pins, actions, jumps and every other reader of messageId see the copy exactly as before. setBubbles: a copy with appCopyMessageId is dropped when, and only when, a row with that id is in the list, with or without the browser mark; the same-words rule (an own row with the same text from up to a minute before) no longer hides it. Copies without an exact id (Telegram, Slack, an entry with no device or request id) keep the old rules unchanged.
- tests/unit/console-chats-page.test.ts: the 202-retry case becomes four page cases driven by one helper that holds the retried POST's answer open while the server's row is in the feed, then releases it. A watcher on the page records the bubble count for the message's text after every DOM change, and the helper waits for the outbox's own stored entry to be removed (actual settlement), not only for the copy to leave the screen. Cases: row marked (one bubble at every change); row unmarked (one at every change; before this change 1, 2, 1); an earlier own message with the same words (both show, never three: the copy is seen beside it); another browser's row with the same words and the same request id (both show); a delivery-only event for the send's id before its row (one bubble, and once it reads 'delivered' it never reads anything else). In the two same-words cases this send's own row is published only after the copy has been seen beside the other row, so that order is proved rather than left to timing. Every case records whether the shown status ever went back from 'delivered'. A fifth case checks appMessageIdFor against derivedEventId across the hash's 64-byte block edges and a non-ASCII id, and that the id differs by request and by device. The fake server's ids are derivedEventId from src. The fake IndexedDB also exposes its databases map so the test can read the outbox store.

## Why

console-chats-page.test.ts failed 3 times on the Studio (22 Nov twice, 14 Dec). Reading it showed its faked row lacked the browser mark, so the test depended on the outbox's acceptance arriving within its wait. Operations then reproduced the display double at the paint call. The real server's app events feed (mobileConversationRoutes.ts 1394-1420) leaves the mark off when originClient returns null: an unreadable or missing key-ledger entry, a non-browser activation, or an unverified origin. Operations' replay of a first version (49d5e910, not screened) also showed (a) the double still painting while an asynchronous digest was pending, and (b) the same-words rule hiding a different pending send. Its review of the next draft showed (c) that a copy carrying the id as messageId could have its shown status flipped by a delivery-only event. This version closes all three.

## Decision-point inventory

One display rule changes: a saved copy that carries the server's exact id is replaced only by the row with that id. invariant: the id is the server's own deterministic derivation from the signing device and the request id, so an exact match is the same message and anything else is another message.

## 1. Over-block

A copy is dropped only by its exact id. Two sends of the same words have different request ids; the same request id from another browser has a different device id. Neither drops the other.

## 2. Under-block

If the server ever gave the row an id other than its derivation, the copy would stay beside the row until the outbox accepts the send, which then removes the copy: a brief double, as on main without the mark, never a lost message. The server derives the id this way on every accepted app send (mobileConversationRoutes.ts 1007-1009).

## 3. Level-of-abstraction fit

The page's existing exact-id rule. The id comes from the same inputs the server uses.

## 4. Signal vs authority compliance

Display only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point: the match is an exact id comparison.

## 5. Interactions

ownIds, ownCheck, the outbox and its acceptance path are unchanged. The copy's messageId is not used for reactions, pins, replies or forwarding: those read eventId or refuse 'local:' bubbles. The hash runs once per saved copy per layout: a few microseconds for a short string. The copy's messageId stays null, so applyEvents' delivery events, isPinned, jumpTo and source lookups treat it exactly as on main (One Decision Card and Operations found that a messageId on the copy let a delivery-only event flip its status).

## 6. External surfaces

The dashboard's chat page display, and the apps that embed the console.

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

## 7. Multi-machine posture (Cross-Machine Coherence)

No state. The id is derived from the device and the request id, so any machine's row for that send matches it.

## 8. Rollback cost

Revert the commit.

## Seen before

- **Searched:** the Studio verify records for console-chats-page failures, and the chat page's own-row and saved-copy rules
- **Found:** 3 failures of console-chats-page.test.ts on the Studio (22 Nov 2026 twice, 14 Dec 2026); the 202-retry case added 8 Nov 2026
- **Differs:** the saved copy is matched by the server's own message id, known before the first paint, and only by it

## Second-pass review

**Reviewer:** Ladder Operations (non-author). Its replays are in the ladder-operations handoffs as chat-paint-79c3cf5c.md (sha256 a1da9ee6) and chat-paint-49d5e910.md (sha256 01629ff4). The answer on this commit is recorded in the pull request's description.

**Pictures reviewed (Ladder Operations' review):** In held-before-390.png the same send appears twice, saved and delivered. In held-after-390.png only the delivered bubble remains. Both are held DOM fixture renders at 390 by 844.
