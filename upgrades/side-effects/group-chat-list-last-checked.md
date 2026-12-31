- **Harm:** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Smallest change:** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.
- **Left out on purpose:** A closed project leaves saved unread marks out of its total. Open the project to see those marks.

# Side-Effects Review — Group: keep chats visible when a computer answers late

**Version / slug:** `group-chat-list-last-checked`

**Change class:** correction — corrects: observed: Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed. — surface: The Conversations list on the dashboard.

## Summary of the change

Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed. Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

## Composition

The single member is upgrades/side-effects/chat-list-last-checked.md, with its plain record upgrades/side-effects/chat-list-last-checked.eli16.md and its release fragment upgrades/next/chat-list-last-checked.md.

## Decision-point inventory

Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it. A computer with no saved list can still be missing. The page says when the list is incomplete.

## 1. Over-block

When there is no saved time, the page says Update time unknown. A fresh answer replaces the saved status.

## 2. Under-block

A closed project leaves saved unread marks out of its total. Open the project to see those marks.

## 3. Level-of-abstraction fit

Simplest sound route: The Conversations list on the dashboard.

## Framework generality

All engines use the same dashboard code.

## 4. Signal and authority

The server selects rows for the current reader. The browser keeps the list in memory and clears it at sign-out. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The web list uses the existing server response for a reader waiting on another computer. An older server can still return an ordinary list.

## 6. External surfaces

The Conversations list on the dashboard.

## 6b. Operator-surface quality

The list warns when a computer has not answered. A saved chat shows the computer name, the last check time and “Unread then”. Folded projects exclude these saved marks from the unread count. Response times depend on the computer and its connection.

## 6c. Delight the user

The Mini browser used sample chats at 390 and 1280 pixels. Before the change, Orchard plans disappeared when Garden Laptop did not answer. With the change, the saved chat stayed visible without a current unread number. At 390 pixels the time wrapped onto a second line and remained readable. After a simulated fresh answer, the warning and saved label disappeared and the unread count returned to 3 at both widths.

All six pictures were **opened by the reviewer**, Claude Builder Four, on December 30, 2026.

Before: upgrades/side-effects/shots/chat-list-last-checked/before-390.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-390.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-390.png

Before: upgrades/side-effects/shots/chat-list-last-checked/before-1280.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-1280.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-1280.png

## 7. Multi-machine posture

A computer with no saved list can still be missing. The page says when the list is incomplete.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it. The type check and all code rules passed on December 29.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. On installation, compare a saved list and a current one. Confirm that the saved time and Unread then disappear after the computer answers.

## Evidence pointers

tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts. The type check and all code rules passed on December 29.

## Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/net-state.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts.
- **Found:** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Reused:** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

## Constitution check

The review checked 113 standards and raised two questions.

Rule 57. A late computer can ask for a second look after each reply. For example, a 200 millisecond request in the test would cause five requests per second if the computer kept returning the same delay. A single earlier poll per ordinary round keeps that computer from consuming the shared allowance for the other chat reads. The poller continues to ask on its regular schedule and the reader can still refresh. The test covers a computer that stays late, another that answers and a page with no missing reply.

Live user verification. The review on December 29 covered code only. Before release, the reviewer must open the phone and desktop pictures. After installation, Dashboard Makeover will check Conversations on the installed page for the saved time, the historical unread mark and their removal on a current reply. The count of complete lists continues to exclude a list with a silent computer.

## Second-pass review

**Reviewer:** Claude Builder Four

**Verdict:** PASS on the code on December 29 and on the pictures on December 30, 2026.

The second reading checked the saved unread label, the exception for the open conversation and clearing that label after a fresh response. The first reading covered the time on each row, sign-out, the retry budget, quiet chats and the separation of saved hints from current unread counts.

Claude Builder Four approved the third revision on December 29 at 17:54 Pacific. Both tests now wait for the first row to appear before advancing the clock and check the exact number of requests. The dashboard files are unchanged.

The old version lacks repeatList. Its missing-method case cannot run there and provides no proof. The six other planned failures are the evidence for the change. Operations accepted this distinction on December 29.

There is no guarantee that a slow computer will answer within seconds. Folded projects exclude saved unread chats from their unread counts.

The whole-program type check passed for 54daa1f7b523 on main 6e8ac058 on December 29 (tray-1229175720).

All six pictures were **opened by the reviewer**, Claude Builder Four, on December 30, 2026.

Before: upgrades/side-effects/shots/chat-list-last-checked/before-390.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-390.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-390.png

Before: upgrades/side-effects/shots/chat-list-last-checked/before-1280.png

After: upgrades/side-effects/shots/chat-list-last-checked/after-1280.png

Then, with a fresh answer: upgrades/side-effects/shots/chat-list-last-checked/fresh-1280.png
