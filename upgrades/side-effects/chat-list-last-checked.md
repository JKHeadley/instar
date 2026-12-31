# Keep chats visible when a computer answers late: side effects

**Change class:** correction — corrects: observed: Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed. — surface: The Conversations list on the dashboard.

Tier 1. Runtime file: dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/net-state.js. Test file: tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts.

- **Harm removed.** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Smallest change.** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.
- **Left out on purpose.** A closed project leaves saved unread marks out of its total. Open the project to see those marks.
- **Over-block and under-block.** A closed project leaves saved unread marks out of its total. Open the project to see those marks.
- **Failure.** When there is no saved time, the page says Update time unknown. A fresh answer replaces the saved status.
- **Does the server wait?** One early retry uses the normal read budget. No response time is guaranteed.
- **Layer and authority.** The server selects rows for the current reader. The browser keeps the list in memory and clears it at sign-out. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A computer with no saved list can still be missing. The page says when the list is incomplete.
- **External surfaces.** The Conversations list on the dashboard.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: On installation, compare a saved list and a current one. Confirm that the saved time and Unread then disappear after the computer answers.

## Seen before

- **Searched:** dashboard/console/chats-model.js, dashboard/console/chats.js, dashboard/console/net-state.js and the tests in tests/unit/console-chats-model.test.ts, tests/unit/console-chats-page.test.ts, tests/unit/console-net-state.test.ts.
- **Found:** Chats from a slow computer could disappear during a refresh, leaving the reader unsure whether the conversations still existed.
- **Reused:** Ask for the most recent list available to the same reader and show the time beside each saved chat. Use one early retry when the server asks for it.

## Constitution check

The review checked 113 standards and raised two questions.

Rule 57. A late computer can ask for a second look after each reply. For example, a 200 millisecond request in the test would cause five requests per second if the computer kept returning the same delay. A single earlier poll per ordinary round keeps that computer from consuming the shared allowance for the other chat reads. The poller continues to ask on its regular schedule and the reader can still refresh. The test covers a computer that stays late, another that answers and a page with no missing reply.

Live user verification. The review on December 29 covered code only. Before release, the reviewer must open the phone and desktop pictures. After installation, Dashboard Makeover will check Conversations on the installed page for the saved time, the historical unread mark and their removal on a current reply. The count of complete lists continues to exclude a list with a silent computer.

## Framework generality

All engines use the same dashboard code.
