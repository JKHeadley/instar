# Side-Effects Review — Look up a feedback receipt by its number

**Version / slug:** `group-feedback-receipt-lookup`

**Change class:** capability — ladder: not applicable: this read-only lookup shows reports the same signed-in person can already read and adds no rollout switch

1. **Harm:** a person with a report number had no way to ask about it. Somebody had to read the whole list, and a report that had left the list of 1,000 had no answer at all. One case was examined on 24 December 2026: fb-135e3043-add is missing from one machine's list, while the received reports on that machine hold it. How often this happens was not counted.
2. **Smallest change:** one read-only route, one small module that builds the answer, one read of the received reports by number, one button with a sheet, one awareness entry.
3. **Left out:** asking the other machines; any automatic "fixed in version X", which needs proof that a published version contains the fix and that this machine runs it; and the version on the receipt at filing time, which is a separate change.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| One receipt by its number; storage, delivery and fix are three answers | group-feedback-receipt-lookup.md | upgrades/side-effects/feedback-receipt-lookup.eli16.md |

## Decision points

One is added: which of the known states each of the three answers has. It is read from stored facts, never judged. `fix` has one value, `not-confirmed`, also when the received reports call the matter resolved, because that status is no proof.

- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** a text that cannot be a report number is refused with an example. Spaces, capitals and a missing "fb-" are accepted.
2. **Under-block:** a report filed on another machine is not found here, and the answer says that this is possible.
3. **Level of abstraction:** the words are built once on the server; the page and the agent show the same ones.
4. **Signal vs authority:** nothing is decided or changed by a lookup. See docs/signal-vs-authority.md.
5. **Interactions:** the received reports are first brought up to date with a read limited to 500 new lines, as the existing statistics route does. If that read fails, or rows are left unread, a missing number is answered with "try again", never "not found". For a report that only the received reports hold, "Filed" shows the day it was received, because no other date is stored there.
6. **External surfaces:** one new route behind the same token as the list. Scoped sessions stay refused, as for the list. It gives number, title, version, date and the three answers; the description, the agent's name and the sender's address stay out. On a machine that receives reports from other agents, their titles can be looked up by exact number with the token that already shows such titles in the work queue.
7. **Multi-machine posture:** machine-local by design: each machine keeps its own list, and the answer says so.
8. **Rollback cost:** revert the commit. Nothing is stored.

## Framework generality

The route, the page and the awareness entry are the same for claude-code, codex-cli and gemini-cli sessions.

## Self-action

unbounded-self-action: no timer, retry, job or message is added. One tap makes one read.

## Tests

- Without the change but with the new tests: on 24 December 2026, exactly the 11 new cases in existing or new test files fail, and the test file of the new module cannot load (receipt scr-js813red1-c84cd2c2).
- With the change: on 24 December 2026, joined with main 09485d1b, 1192 of 1192 unit, 116 of 116 integration and 70 of 70 e2e cases pass in 68 files, none skipped (receipt scr-js813fix1-a0743974).
- Joined with the change that puts the version on the receipt, one new route case read a report filed by that change's cases. It now picks its own report by title; the program's files are unchanged.
- tests/integration/feedback-execute-dns-sandbox.test.ts is not in this package's list, because it does not reach any file of this change. It is red wherever the temporary folder is reached through /tmp, also without this change, and another change repairs it.
- Lint with the type check of the whole program: green on 24 December 2026.

## 6b. Operator-surface quality

Reachable with one tap in the Feedback section, also where the feedback factory is off. Plain words, one column at 390 wide. The form is in a sheet, so the page's own refresh does not wipe a half-typed number.

## 6c. Delight the user

Before, the Feedback section had no way to ask about one report. After, it has one quiet button between the progress line and the work queue. The sheet has one field, one main button with its whole label, and an answer in short labelled lines: report, version, date, this machine, delivery, fix. The report number is shown on purpose, because it is what the person typed. The date reads as a day, not as a stamp. The Mac, iPhone and Android apps embed or link this page; their own screens do not change.

All pictures show the console's own page from the tree before and after this change in Chromium, 390 by 844, in the same state, on 24 December 2026. A small fixture server answered with invented numbers for the section. The words of the receipt come from this change's own module, fed with the number, version and date of the example report. They are not pictures of a live dashboard.

- Before: upgrades/side-effects/shots/feedback-receipt-lookup/before-390.png
- After: upgrades/side-effects/shots/feedback-receipt-lookup/after-390.png
- Before: none — new screen: the sheet that the button opens did not exist
- After: upgrades/side-effects/shots/feedback-receipt-lookup/sheet-390.png
- Before: none — new screen: the same sheet for a number that is not found
- After: upgrades/side-effects/shots/feedback-receipt-lookup/not-found-390.png

Open them from here: [before](shots/feedback-receipt-lookup/before-390.png), [after](shots/feedback-receipt-lookup/after-390.png), [found](shots/feedback-receipt-lookup/sheet-390.png), [not found](shots/feedback-receipt-lookup/not-found-390.png).

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A person or agent starts one read; no action is added.

## Seen before

- **Searched:** the history of main for the feedback routes and page, the open pull requests and the waiting packages named by Studio Turns, on 24 December 2026.
- **Found:** the list, a retry and the statistics of received reports exist; no lookup by number did.
- **Differs:** this change answers for one report and says what is not known.

## Constitution check

One completed run on the final text, 24 December 2026, 112 standards, one point: are the two fixed limits needed, 500 new rows for one read and 64 characters for a number. Answer: the 500 is the existing limit of the store's read, used in the same way by the statistics route; it rejects nothing, because the answer is then "try again" and the next lookup reads on. A report number has 15 characters; the reader of this change checked the 20,525 received reports of one agent, and the pattern refuses none. The limit only keeps arbitrary long text out of the search. Nothing was changed. The pictures cannot be read by the check and were left out of its input.

## Second-pass review

**simplestRobustRoute** Outcome: a person learns from one number what is known about a report. The lookup in the received reports is the one part beyond the local list; without it the examined example would have no answer. Nothing here can stop or delay other work.

**Reviewer:** Ladder Operations, who did not write this change, read all 11 files and passed the code at head 0adf9c77 on 24 December 2026. At the first head it found that rows left unread would have been answered with "not found"; that is repaired and tested.

**Pictures reviewed:** a separate reader, who did not write this change, looked only at the pictures upgrades/side-effects/shots/feedback-receipt-lookup/before-390.png, upgrades/side-effects/shots/feedback-receipt-lookup/after-390.png, upgrades/side-effects/shots/feedback-receipt-lookup/sheet-390.png and upgrades/side-effects/shots/feedback-receipt-lookup/not-found-390.png on 24 December 2026: CONCUR on all. The three answers stay apart and nothing suggests a fix. After its first reading the report's title became a labelled row, because it had looked like the answer. Left as polish: the not-found text could suggest checking for a typing mistake. The states stored here, not delivered and lookup failed were not pictured.
