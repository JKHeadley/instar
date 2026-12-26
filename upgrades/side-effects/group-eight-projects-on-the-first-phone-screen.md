- **Harm:** on a phone the first screen of the Work page shows one whole project out of a long list. An introduction and an empty panel stand in front of the list, and every row takes several lines. Seen on the installed page, release 1.3.2659, on 26 December 2026, at 390 by 844.
- **Smallest change:** the introduction and the empty panel go, two links that nobody needs first move behind the projects, and a closed row is one line: a sign for the state, the name, the arrow. Counts, reasons and actions stand in the opened row.
- **Left out on purpose:** real requests and warnings stay in front of the projects. What a project needs from the person stays in the closed row. The order of the projects comes from the server and was right already. An attached app keeps its Open button in the closed row, as docs/specs/project-apps.md asks. Everything the server sends stays as it is.

# Side-Effects Review — Group: about eight projects on the first screen of a phone

**Version / slug:** `group-eight-projects-on-the-first-phone-screen`

**Change class:** correction — corrects: observed: on 26 December 2026, on release 1.3.2659, the first phone screen of the Work page showed one whole project out of a long list; an introduction and an empty panel stood in front, and every row was several lines high — surface: dashboard, Work, the list of projects

## Summary of the change

work.js leaves out the introduction and the empty lane, and puts the link to the internal cards and the search behind the projects. projects.js draws the short row and puts counts and the stop reason into the opened one. projects-model.js says whether a project was ever due a check. console.css has one row form for all widths. Tier 1, the lightest of the review levels: how one page looks, undone by a revert.

## Composition

The single member is upgrades/side-effects/eight-projects-on-the-first-phone-screen.md, with its plain record upgrades/side-effects/eight-projects-on-the-first-phone-screen.eli16.md and its release fragment upgrades/next/eight-projects-on-the-first-phone-screen.md.

## Decision-point inventory

None. The row tells; it decides nothing about a project.

## 1. Over-block

None. Nothing is refused, and every sentence that left the closed row stands in the opened one.

## 2. Under-block

On a phone a closed row shows a sign and not the words of the state. The words are read aloud by a screen reader and stand first in the opened row.

## 3. Level-of-abstraction fit

Simplest sound route: the one place that draws the page and the one that draws a project row. A second list for phones would have been a second thing to keep right.

## Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It stands on the change that added the arrow (1365). The change that fills in the purpose of more projects (1388) works on the server; the purpose stands in the opened row only.

## 6. External surfaces

The Work page of the dashboard: the parts in front of the projects and the closed project row. No route, request format or stored data changes.

## 6b. Operator-surface quality

The list leads the page unless something waits for the person; then that leads. No button is new. The link to the internal cards and the search move behind the projects. No raw values or ids are added. Every row is at least 44 pixels high, and at 390 pixels nothing runs off the side.

## 6c. Delight the user

One look shows many projects and which of them are stuck.

1. Clear visual hierarchy: what waits for you, then the projects, those that need you or are stuck first.
2. One obvious next action: the whole row opens, and the arrow says so.
3. Calm spacing and type: one line for each project instead of three to five.
4. No internal ids or raw formatting: the closed row holds a sign and a name.
5. Polish matched across surfaces: phone and computer use the same row; the computer has room for the words of the state.

The pictures show both versions with made-up projects, at 390 by 844 and 1280 by 728 in Chrome on 26 December 2026. They do not show a live dashboard or a physical phone.

The first screen. Phone

- Before: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/before-first-390.png

![Before: The first screen. Phone](shots/eight-projects-on-the-first-phone-screen/before-first-390.png)

- After: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/after-first-390.png

![After: The first screen. Phone](shots/eight-projects-on-the-first-phone-screen/after-first-390.png)

The first screen. Computer

- Before: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/before-first-1280.png

![Before: The first screen. Computer](shots/eight-projects-on-the-first-phone-screen/before-first-1280.png)

- After: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/after-first-1280.png

![After: The first screen. Computer](shots/eight-projects-on-the-first-phone-screen/after-first-1280.png)

Further down the list. Phone

- Before: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/before-further-390.png

![Before: Further down the list. Phone](shots/eight-projects-on-the-first-phone-screen/before-further-390.png)

- After: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/after-further-390.png

![After: Further down the list. Phone](shots/eight-projects-on-the-first-phone-screen/after-further-390.png)

The first row opened. Phone

- Before: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/before-open-390.png

![Before: The first row opened. Phone](shots/eight-projects-on-the-first-phone-screen/before-open-390.png)

- After: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/after-open-390.png

![After: The first row opened. Phone](shots/eight-projects-on-the-first-phone-screen/after-open-390.png)

The first row opened. Computer

- Before: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/before-open-1280.png

![Before: The first row opened. Computer](shots/eight-projects-on-the-first-phone-screen/before-open-1280.png)

- After: upgrades/side-effects/shots/eight-projects-on-the-first-phone-screen/after-open-1280.png

![After: The first row opened. Computer](shots/eight-projects-on-the-first-phone-screen/after-open-1280.png)

## 7. Multi-machine posture

No state. The page shows what it has already read, from the same two reads as before. Who can see the projects does not change: the server gives them to the owner and sends every other member of a team an empty list. Sharing them with members or guests would be a decision of the server and its access rules; this page would then show what it is sent, without a change here.

## 8. Rollback cost

Revert the commit. Nothing is stored.

## Conclusion

The list can be read at a glance, and what needs the person still comes first. Both versions of the page in Chrome on 26 December 2026, 49 made-up projects and nothing to decide. Whole rows on the first screen at 390 by 844: 3 before, 10 after. At 1280 by 728: 3 before, 9 after. The lowest row is 44 pixels high. Nothing runs off the side. An independent reader who had not built the page looked at the phone picture for three seconds and said (review record of Design Standards, 26 December 2026, 04:26 Pacific): "It’s a list of my 49 projects. I’d tap a project’s name or the arrow on the right to open it."

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

## Evidence pointers

tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-project-rows.test.ts and tests/unit/console-work-my-board.test.ts. Both versions of the page in Chrome on 26 December 2026, 49 made-up projects and nothing to decide. Whole rows on the first screen at 390 by 844: 3 before, 10 after. At 1280 by 728: 3 before, 9 after. The lowest row is 44 pixels high. Nothing runs off the side. An independent reader who had not built the page looked at the phone picture for three seconds and said (review record of Design Standards, 26 December 2026, 04:26 Pacific): "It’s a list of my 49 projects. I’d tap a project’s name or the arrow on the right to open it."

## Seen before

- **Searched:** the page, the list and its styles, the papers for the Work page, the project rows and the project apps, the tests, open pull requests and waiting changes, and the messages of the owner for the removed parts.
- **Found:** the server already sorts by need: what waits for the person, stopped, stalled, then the rest. A word search of the owner’s kept messages from May 2026 on, for the work board together with waiting, empty or no cards, found none that asks for the introduction or the empty panel. That search has gaps: not every machine keeps such a record, and it can miss other wording. The button of an attached app in the closed row is part of an approved plan, so it stays.
- **Differs:** the change before this one (1365) took a cut-off report out of the closed row and added the arrow. This one stands on it.

## Constitution check

One completed run, 113 standards, four possible points, all answered. The run led to one more reader and to three clearer sentences; no code changed.

- **At a glance: does the first screen show what is good and what is stuck?** Nobody had been asked. A third independent reader then saw the first phone picture for three seconds without a hint and named all five stalled and all six moving projects rightly, by the red crosses and the arrows. Not shown: the page has no trend, so "getting worse" cannot be read from it, and an arrow means that a project moves, not that all is well. A second reader was unsure how the small dot differs from the hollow circle. Both mean that nothing is wrong; the words stand first in the opened row and are read aloud.
- **An agent serves a team.** The server decides who gets the projects: the owner gets them, every other member an empty list. That is older than this change and stays. The page shows what it is sent, so a later sharing with members needs nothing here.
- **Quoted readers need their source.** Each quote now names the record it stands in, with its time.
- **"No message of the owner asks for it" said too much.** The sentence now names the words searched, the period and the gaps. The parts were not needed for a real request either way: cards that wait still stand in front.

## Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code of the draft on 26 December 2026 with everything around the changed lines, the fields of the server behind them, all new cases and the older tests that name these places. Design Standards, a session that did not write the change, judged the layout and the signs. Claude Builder Two wrote the code, the tests and this record.

**Verdict:** PASS on the code, sign-off on the look

1. A real request does not get lost: the lane for waiting cards is left out only when it holds no card and nothing more is waiting.
2. No sentence is lost: what left the closed row stands in the opened one. A stop reason that was hidden when the project also waited for the person is now shown there.
3. Asked for by Design Standards and done: a project that only says it is done must not carry the check mark of a finished one. It has a half-filled circle, and a test holds that every state has its own sign.
4. Asked for by No Security Stalls and done: a project that is only on record gets a calm dot. A question mark is kept for a check that gave no answer.
5. The wait of the browser test is sound: all rows appear at once, and the wait ends with a clear error after 15 seconds.
6. An independent reader looked at the first phone picture for three seconds and said what the list is and how to open a project (same record, 04:26 Pacific; the words stand under the measurements).
7. A second look at the scrolled phone picture by an independent reader (review record of Design Standards, 26 December 2026, 04:28 Pacific): "Nothing looks broken. I’d guess the small gray dot means the project is idle, though I’m unsure how it differs from the hollow circle." So the dot raises no false alarm, but its exact meaning is learned from the words in the opened row. Design Standards accepts that; the words stay one tap away and are read aloud.
8. A third independent reader saw only the first phone picture for three seconds, without a hint, and was asked which projects are in trouble and which go well (same record, 04:54 Pacific). All five stalled and all six moving ones were named rightly: "The red crosses stand out immediately." and "The teal arrows suggest progress, though I’m less sure they mean everything’s going well." An arrow says that a project moves and no more; the page shows no trend.

**Pictures reviewed (Design Standards):** before-first-390.png, after-first-390.png, before-first-1280.png, after-first-1280.png, before-further-390.png, after-further-390.png, before-open-390.png, after-open-390.png, before-open-1280.png and after-open-1280.png.
