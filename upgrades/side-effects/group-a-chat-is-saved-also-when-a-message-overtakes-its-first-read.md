# Side-Effects Review — A chat is saved in the browser also when a message overtakes its first read

**Version / slug:** `group-a-chat-is-saved-also-when-a-message-overtakes-its-first-read`

**Change class:** correction — corrects: observed: on 27 December 2026 a full test run was red because a chat that the page showed had no saved copy in the browser — surface: dashboard/console/chats.js

## Three questions

1. **Harm removed, and how often:** a chat you have read can be missing from the chats saved in this browser when you are offline. On 27 December 2026 it made one full test run red, and it came back five times in 240 repeats on main, on two Macs and on Linux.
2. **Smallest change:** a first read that a new message overtook is no longer thrown away for the saved copy; it stores what the page then shows. One place in one file, one test case that forces the order, and the browser case now says which of its waits ran out.
3. **Left out on purpose:** longer waiting times, and a second place that writes the copy. A read that is overtaken later, when the chat already stands, stays as it is: there the new message itself writes the copy.

## What is known and what is inferred

- Known: in all five red repeats the page showed the message, the history was ready and the saved list was empty. The first read of the chat and the read of new events began 2 to 4 ms apart.
- Known: nothing wrote the copy later, because that chat stayed quiet.
- Not measured: how often a person has met this. The saved chats are new since 27 December 2026.

## What changes

- `dashboard/console/chats.js`: when a new message arrives during the first read of a chat, the saved copy is written from both together, in the order the page shows them.
- `tests/unit/console-chats-page.test.ts`: one new case lets the message arrive during the first read and wants both messages in the copy.
- `tests/e2e/web-chat-durable-outbox-alive.test.ts`: the case about saved chats names the wait that ran out and what the page showed.

## 1. Over-block

None found: the copy holds the same messages the page shows at that moment, and the newest 50 at most, as before.

## 2. Under-block

If the chat is left before its first read ends, no copy is written. That is as before: a page that was left stores nothing.

## 3. Level-of-abstraction fit

In the one function through which every read of a chat goes and which already writes the copy.

## 4. Signal vs authority compliance

No permission is touched. The copy is written only while the sign-in is valid, by the same check as before.

## 4b. Judgment-point check

None. Whether a message arrived during the read is counted by the page itself.

## 5. Interactions

The read of new events still writes the copy once the chat stands. An older read still cannot replace a newer copy, because the order of the reads is checked as before.

## 6. External surfaces

None.

## 6b. Operator-surface quality

The conversations page of the dashboard. A person sees the same page as before. Offline, a chat they have read is in the list of saved chats also when a message arrived just as they opened it.

## Agent proposes, operator approves

Unchanged. This change asks nobody for an approval and answers none.

## 6c. Delight the user

The list of saved chats now holds a chat that was missing by chance.

- Screenshots: no visible change — the list, its words and its look are the same; only a row that was missing by chance is there.

## Self-action
none. The same write that was skipped before, no new timer and no repeat.

## Simplest robust route
simplestRobustRoute: Required outcome: a chat that was read is saved. Changing only the test is out: a person would still miss the chat offline. A second write behind the first read is out: two places would then have to agree. Failure prevented: a chat without a copy. Guard: one test case that forces the order and fails without the change.

## 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the copy belongs to one browser.

## Team posture
The copy belongs to the person who is signed in in this browser. It is private from the start: encrypted, readable only with that sign-in, never sent to another person or machine, and erased when the sign-in ends. Sharing it is not possible, before and after. Who may see and who may act: unchanged.

## 8. Rollback cost
Revert the commit. Copies written meanwhile stay in the person's browser, encrypted and in the same form as before; the older page reads them, and they are erased when the sign-in ends.

## Seen before

- **Searched:** every place in the conversations page that writes the saved copy, and the open changes to the same file
- **Found:** two places, the read of a chat and the read of new events; each left the write to the other in this one case
- **Differs:** no open change repairs it; one open change touches the same file at other lines and joins without a conflict.

## Constitution check

The constitution check was run once on 27 December 2026, at 14:08. It named three points. Two were taken into this paper: who owns the copy and that it is private, and what stays in the browser after a revert. One stays as it is: the limit of the newest 50 messages was there before, this change neither sets nor moves it, and the full chat stays at the agent.

## Second-pass review

**Reviewer:** Ladder Operations (non-author) — PASS on 27 December 2026: read in the code, the copy now holds what the page shows a moment later, only while the first history does not stand; local bubbles stay out.
