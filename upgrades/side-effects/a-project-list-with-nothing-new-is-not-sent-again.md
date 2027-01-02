# A project list with nothing new is not sent again: side effects

**Change class:** correction — corrects: observed: the list of projects was sent whole at almost every question although nothing in it was new — surface: the projects page in the app and on the web

Tier 1. Runtime file: src/server/conversationPeerPages.ts, src/server/workProjectsRoutes.ts. Test file: tests/unit/work-projects-read.test.ts, tests/e2e/project-apps-alive.test.ts, tests/integration/telegram-reads-silent-machine.test.ts.

- **Harm removed.** Each app of a project carries a short summary with the time it was made. The server makes the summary anew every little while, so this time moves although the summary says the same. The mark of the list was made from every letter of it, the time included. So the mark was a new one almost every time, and the phone loaded the whole list again for nothing. Seen on 30 December 2026.
- **Smallest change.** The mark leaves out the minutes of that time. The function that does this for the clock times of silent machines exists already and takes one more field. No new setting, file or timer.
- **Left out on purpose.** The list itself, how often it is asked for, and who may see what stay as they are. A question without a mark gets the whole list as before.
- **Over-block and under-block.** Over-block and under-block: when the whole list is sent and when the short answer.
- **Failure.** A summary that cannot be read is part of the mark as such, so its loss brings the whole list. An error of the route is answered as before.
- **Does the server wait?** Nobody waits longer. The mark is made from the answer that is ready anyway. No model is asked.
- **Layer and authority.** It gives no new authority and hides nothing: the mark is made from the answer that this reader may see. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server marks its own answers. If another machine is asked the next time, the whole list comes once.
- **External surfaces.** The list of projects in the app and on the web page.
- **Rollback.** Reverting the commit brings the whole list back at each question. Nothing is left over.
- LIVE: on with the installation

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

## Framework generality

The app and the web page ask the server for the list of projects again and again. They send back the mark (ETag) of the last list, and a server that has nothing new answers with a few bytes instead of the whole list.
