- **Harm:** a project page whose deciding number is not measured yet named no day when another number was already measured. The page was grey, and nobody could see when to look again. Behind the tap stood only "Never measured so far.", also when readings existed but were too few.
- **Smallest change:** two small functions in the page's own word file and their use at two places of the page. No server code, no style, no new route.
- **Left out on purpose:** any change of what is measured, of when a number counts, of the colours, and of the overview of all projects.

# Side-Effects Review — Group: a project page says when its first number comes

**Version / slug:** `group-project-page-names-first-number-day`

**Change class:** correction — corrects: observed: in December 2026 the pages of several projects whose deciding number was missing named no day while another number led the page, and called a number with too few cases never measured — surface: the page of one project in the dashboard

## Summary of the change

project-metrics-model.js gets soonText, which gives the sentence with the day when the deciding number is missing and another number leads, and missingText, which says why a number has no value and adds the note of the project. project-metrics.js paints the first under the state of the page and uses the second in the details.

## Composition

The single member is upgrades/side-effects/project-page-names-first-number-day.md, with its plain record upgrades/side-effects/project-page-names-first-number-day.eli16.md and its release fragment upgrades/next/project-page-names-first-number-day.md.

## Decision-point inventory

Whether the line with the day is shown, and which of three reasons stands behind the tap. Both follow from fields the server sends.

## 1. Over-block

A project that gave no day, or a day that does not exist in the calendar, gets no line. The page does not guess one.

## 2. Under-block

The day is the one the project named. If the project does not keep it, the page still shows that day until the project changes it or the number is there.

## 3. Level-of-abstraction fit

Simplest sound route: the server already sends the day, the note and the number of cases, so only the page was missing.

## Framework generality

No framework difference. The page shows measured numbers, whichever program works on the project.

## 4. Signal and authority

No new authority. Who may open the page is decided by the server, as before. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made by the page. Whether there are enough cases is decided by the server. No model call is added.

## 5. Interactions

The colours, the leading number, the alerts and the overview of all projects are unchanged. A page without any number keeps the sentence it had.

## 6. External surfaces

One line on the page of a project, and the sentences behind the existing tap "How this is measured".

## 6b. Operator-surface quality

The page of one project gets one short line under its state: the day on which the number that decides is expected. The line is there only while that number is missing. Behind the tap, a missing number says why it is missing. Nothing is decided on this page. Agent proposes, operator approves: this change asks for no approval and touches none.

## 6c. Delight the user

A person who sees a grey page knows on which day to look again.

1. Clear visual hierarchy: the state first, then the day, then the number that is measured already.
2. One obvious next action: there is nothing to do; the detail stands behind the existing tap "How this is measured".
3. Calm spacing and type: the line uses the quiet style the page already has for such a day.
4. No internal ids or raw formatting: the day is written as a day, and the reasons are plain sentences.
5. On a phone the line stands alone in its row and wraps like the other text.

The pictures show an invented project.

One project page. Phone

- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-390.png

![Before: One project page. Phone](shots/project-page-names-first-number-day/before-390.png)

- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-390.png

![After: One project page. Phone](shots/project-page-names-first-number-day/after-390.png)

One project page. Computer

- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-1280.png

![Before: One project page. Computer](shots/project-page-names-first-number-day/before-1280.png)

- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-1280.png

![After: One project page. Computer](shots/project-page-names-first-number-day/after-1280.png)

## 7. Multi-machine posture

The page shows the answer of the machine that measures, as before. A machine that does not answer is still said in its own words, and no day is shown for it.

## 8. Rollback cost

Revert the commit. The line and the reasons disappear; nothing was stored.

## Conclusion

A page that is still grey now says when to look again and why a number is missing. To be looked at after the installation: the page of a project whose deciding number is missing while another one is measured shows the day; once the number is there, the line is gone. The project that keeps these pages has said that it looks at them at phone size after the installation.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The line ends by itself: once the deciding number is measured, the page no longer shows it.

## Evidence pointers

tests/unit/project-metrics-model.test.ts. To be looked at after the installation: the page of a project whose deciding number is missing while another one is measured shows the day; once the number is there, the line is gone. The project that keeps these pages has said that it looks at them at phone size after the installation.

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

## Second-pass review

**Reviewer:** Dashboard Makeover, a session that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The day belongs to the number that decides, while another number leads the page, and it disappears once that number is measured.
2. The details keep the note of the project and say when there are too few cases.
3. Both new cases were read, and the fields were compared with what the server sends.
4. The project that measures these numbers wrote the first form of this change. It was taken over unchanged by another session, and neither of the two gave this verdict.
5. This is a reading of the code. The test runs are listed apart.
6. The pictures have a reviewer of their own: Claude Builder Four, who did not write the change. All four were **opened by the reviewer**. Before, the heading says that the deciding number is not measured yet and gives no day. After, the line "First number on Jan 2" stands right under it, and everything else is as before. Nothing is cut off at either width. All names and numbers in them are invented.
- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-390.png
- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-390.png
- Before: upgrades/side-effects/shots/project-page-names-first-number-day/before-1280.png
- After: upgrades/side-effects/shots/project-page-names-first-number-day/after-1280.png
