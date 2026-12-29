# A project page says when its first number comes: side effects

**Change class:** correction — corrects: observed: in December 2026 the pages of several projects whose deciding number was missing named no day while another number led the page, and called a number with too few cases never measured — surface: the page of one project in the dashboard

Tier 1. Runtime file: dashboard/console/project-metrics-model.js, dashboard/console/project-metrics.js. Test file: tests/unit/project-metrics-model.test.ts.

- **Harm removed.** A project page whose deciding number is not measured yet named no day when another number was already measured. The page was grey, and nobody could see when to look again. Behind the tap stood only "Never measured so far.", also when readings existed but were too few.
- **Smallest change.** Two small functions in the page's own word file and their use at two places of the page. No server code, no style, no new route.
- **Left out on purpose.** Any change of what is measured, of when a number counts, of the colours, and of the overview of all projects.
- **Over-block and under-block.** The day is shown only for the number that decides, not for every number that is missing, so the page gets one line and not many.
- **Failure.** If the server sends no day or no note, the page looks as before. If the measuring machine does not answer, the page says that and shows no day.
- **Does the server wait?** Nobody waits. The day and the reason are in the answer the page already reads.
- **Layer and authority.** No new authority. Who may open the page is decided by the server, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The page shows the answer of the machine that measures, as before. A machine that does not answer is still said in its own words, and no day is shown for it.
- **External surfaces.** One line on the page of a project, and the sentences behind the existing tap "How this is measured".
- **Rollback.** Revert the commit. The line and the reasons disappear; nothing was stored.
- LIVE: on with the installation

## Seen before

- **Searched:** the page of one project, its word file, and the fields the server sends for a number.
- **Found:** the server already sends the expected day, the note of the project and the number of cases. The page showed the day only when no number at all was measured.
- **Reused:** the page's own sentence "First number on ...", its rule for which number decides, and its quiet style.
- **Who calls it now:** the page itself, each time it is painted.

## Constitution check

One completed run on 29 December 2026, 113 standards, three possible points, all answered.

- **Is "First number on" with a day a sentence on the first screen?** It is a label of five words, in the quiet style the page already uses for the same day when no number is measured at all. The coloured picture and the state still lead. The sentences that explain why a number is missing stand behind the tap.
- **Was it right to call this a new ability?** No. It is a correction: the page kept silent about a day it had received, and said "never measured" about numbers with too few cases. The class line and the release text now say so.
- **Is the look at the installed page left open?** No. The project that keeps these pages asked for this change and has said that it looks at them at phone size after the installation. Before the change lands the page is shown at both sizes, and the cases run its real code.

## Framework generality

No framework difference. The page shows measured numbers, whichever program works on the project.
