# About eight projects on the first screen of a phone: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, on release 1.3.2659, the first phone screen of the Work page showed one whole project out of a long list; an introduction and an empty panel stood in front, and every row was several lines high — surface: dashboard, Work, the list of projects

Tier 1. Runtime file: dashboard/console/work.js, projects.js, projects-model.js and console.css. Test file: tests/integration/console-project-list-first-screen.test.ts, tests/unit/console-project-rows.test.ts and tests/unit/console-work-my-board.test.ts.

- **Harm removed.** On a phone the first screen of the Work page shows one whole project out of a long list. An introduction and an empty panel stand in front of the list, and every row takes several lines. Seen on the installed page, release 1.3.2659, on 26 December 2026, at 390 by 844.
- **Smallest change.** The introduction and the empty panel go, two links that nobody needs first move behind the projects, and a closed row is one line: a sign for the state, the name, the arrow. Counts, reasons and actions stand in the opened row.
- **Left out on purpose.** Real requests and warnings stay in front of the projects. What a project needs from the person stays in the closed row. The order of the projects comes from the server and was right already. An attached app keeps its Open button in the closed row, as docs/specs/project-apps.md asks. Everything the server sends stays as it is.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: on a phone the state of a closed row is a sign without visible words, so a person has to learn the signs or open the row. An independent reader was unsure how the small dot (only on record) differs from the hollow circle (quiet). The reason why a project stopped is one tap away.
- **Failure.** If the projects or the board cannot be read, the page says so as before. A state the page does not know gets the question mark.
- **Does the server wait?** No. This runs in the browser, with the same two reads as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page shows what it has already read, from the same two reads as before. Who can see the projects does not change: the server gives them to the owner and sends every other member of a team an empty list. Sharing them with members or guests would be a decision of the server and its access rules; this page would then show what it is sent, without a change here.
- **External surfaces.** The Work page of the dashboard: the parts in front of the projects and the closed project row. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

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

## Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.
