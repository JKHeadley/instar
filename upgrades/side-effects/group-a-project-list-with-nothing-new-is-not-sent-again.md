- **Harm:** each app of a project carries a short summary with the time it was made. The server makes the summary anew every little while, so this time moves although the summary says the same. The mark of the list was made from every letter of it, the time included. So the mark was a new one almost every time, and the phone loaded the whole list again for nothing. Seen on 30 December 2026.
- **Smallest change:** the mark leaves out the minutes of that time. The function that does this for the clock times of silent machines exists already and takes one more field. No new setting, file or timer.
- **Left out on purpose:** the list itself, how often it is asked for, and who may see what stay as they are. A question without a mark gets the whole list as before.

# Side-Effects Review — Group: a project list with nothing new is not sent again

**Version / slug:** `group-a-project-list-with-nothing-new-is-not-sent-again`

**Change class:** correction — corrects: observed: the list of projects was sent whole at almost every question although nothing in it was new — surface: the projects page in the app and on the web

## Summary of the change

sendWithSteadyTag in conversationPeerPages.ts now also takes an answer without a part about other machines, and shortens the time of an app summary to its hour before it makes the mark. The projects route sends its answer through it.

## Composition

The single member is upgrades/side-effects/a-project-list-with-nothing-new-is-not-sent-again.md, with its plain record upgrades/side-effects/a-project-list-with-nothing-new-is-not-sent-again.eli16.md and its release fragment upgrades/next/a-project-list-with-nothing-new-is-not-sent-again.md.

## Decision-point inventory

Whether an answer is the same as the last one: everything in it counts, except the minutes of these times.

## 1. Over-block

With each new hour the whole list is sent once, although only the hour has changed. That is on purpose: the page calls a summary older than a day by its date, so the time a reader keeps must not fall far behind.

## 2. Under-block

Within an hour a reader can keep a time that is older than that of the server. The words and counts beside it are the present ones.

## 3. Level-of-abstraction fit

Simplest sound route: one function already decides which clock times do not count. A second one beside it would drift away from it.

## Framework generality

The app and the web page ask the server for the list of projects again and again. They send back the mark (ETag) of the last list, and a server that has nothing new answers with a few bytes instead of the whole list.

## 4. Signal and authority

It gives no new authority and hides nothing: the mark is made from the answer that this reader may see. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The same function marks the lists of conversations. For them nothing changes: they carry no app summaries. A late machine whose rows are there still counts as nothing new, also when a summary time moved in the same moment. The next step of a project, which the list shows since a short time ago, is part of the mark: a new step brings the whole list.

## 6. External surfaces

The list of projects in the app and on the web page.

## 7. Multi-machine posture

Each server marks its own answers. If another machine is asked the next time, the whole list comes once.

## 8. Rollback cost

Reverting the commit brings the whole list back at each question. Nothing is left over.

## Conclusion

What is not new is not sent again, and what is new comes at once. To be looked at after the installation: ask for the list twice within an hour with the mark of the first answer, while only the time of a summary has moved. The second answer must be the short one.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is stored. The mark lives in the answer and in the memory of the reader.

## Evidence pointers

tests/unit/work-projects-read.test.ts, tests/e2e/project-apps-alive.test.ts, tests/integration/telegram-reads-silent-machine.test.ts. To be looked at after the installation: ask for the list twice within an hour with the mark of the first answer, while only the time of a summary has moved. The second answer must be the short one.

## Seen before

- **Nothing new:** the app gets the short answer and goes on showing the list it has.
- **Anything new:** another headline, another count, a new project or a summary that can no longer be read brings the whole list at once.
- **The time under a summary:** “as of” can be up to an hour old while nothing else changes. With the next hour the list comes anew. The page can say “as of 1:05” although the summary was made again at 1:50. It never looks fresher than it is.
- **Different rights:** the mark is made from the answer of each reader, so two people who may see different things never share one.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 31 December 2026 at 6:13 Pacific, 113 standards, 2 possible points, all answered here:

- **Why exactly one hour (Judgment Within Floors):** the page writes the time of a fresh summary with hours and minutes, not only the date of an old one. If only the change to “last updated” counted, a page could show a time that is almost a day old beside a summary that was made a minute ago. The hour is a bound on how far that time may fall behind, and it only decides whether a list is sent, never what is in it. One list too many in an hour is the whole cost.
- **The look after the installation (No Deferrals):** the proof does not wait for it. The cases ask the real route and the assembled server, with the short answer and with the whole one. The look only confirms the same on a running installation. It stands in the list of owed looks with its owner, Claude Builder One.

## Second-pass review

**Reviewer:** App Performance, not the author

**Verdict:** CODE PASS on 30 December 2026, read on febca4a28889f27a1a3997c8f20193a0adcd2295.

1. The first form left the time out altogether. The reviewer asked for the hour, because the page calls an old summary by its date. It is part of this change, with a case of its own.
2. The record says what a person sees: “as of” can be up to an hour old.
3. Carried to a newer base by program: the lines of the change are equal. One line of the projects route now stands beside a line of another change, and both stay. One test case reads through the web address, because the mobile address now gives the choices of the inbox only to the owner's own phone.
4. Joined with the change that gives a late machine a steady mark, and read again on 1 January 2027: PASS on be292fd24a07caa262b221fafcddbb0ea7b12c21. The reviewer read all five files, found the mark of answers without projects unchanged, and compared two live answers of the list: the only time that moved by itself was the one this change is about.
5. The reviewer asked the paper to say it plainly: the page can show “as of 1:05” although the summary was made again at 1:50, at most within the same hour and never with a wrong content.
6. The head 7b57a13258319ea76c5cced2818a4f7b5664e9ce carries the code that was read, line for line, on the newest release.
7. This is a reading of the code. The test runs are listed apart.
