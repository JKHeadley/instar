# A project without a done list says what its state rests on: side effects

**Change class:** correction — corrects: observed: on 26 December 2026 the page dropped the reason that comes with a project state, unless the state was "not known"; shown in Chrome with made-up projects — surface: dashboard, Work, the opened row of a project

Tier 1. Runtime file: dashboard/console/projects-model.js. Test file: tests/unit/work-projects-read.test.ts.

- **Harm removed.** The server can send a reason together with the state of a project. The page shows it only when the state is "not known". A project without a done list that is called "Moving" because of its last message then looks as if somebody had checked it. Seen on 26 December 2026 in Chrome with made-up projects.
- **Smallest change.** One line in the model of the list: a row without a done list shows its reason as it stands.
- **Left out on purpose.** Tracked projects show nothing new. The words "Why it's not known:" stay for the state "not known". The closed row, the signs and the order are unchanged, and so is the server.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: the reason is one tap away, so the closed row alone does not tell a checked state from a guessed one.
- **Failure.** Without a reason from the server the row looks as before.
- **Does the server wait?** No. This runs in the browser, with the same read as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page shows what it has already read, from the same read as before. Who can see a reason does not change: the server gives the projects, with everything in them, to the owner only and sends every other member of a team an empty list.
- **External surfaces.** The opened row of a project on the Work page. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every use of the reason in the page, in the server and in the tests, and open pull requests on the project list.
- **Found:** one place that shows it, for "not known" only, with one test. The change of the first phone screen (1378) edits the same file beside this line and is the base.
- **Not a repeat:** no earlier change showed or removed this reason for another state.

## Constitution check

One completed run, 113 standards, one possible point, answered. One sentence was added to the paper; no code changed.

- **An agent serves a team: may the viewer see what the reason says?** The server decides that before the page gets anything. It gives the projects to the owner and an empty list to every other member; an existing case in the same test file holds this ("a member still gets nothing"). The reason comes in the same answer as the name and the state of the project, so nobody sees more projects than before. If the server ever shares projects with members, it has to decide about the reason there, as about every other field.

## Framework generality

No difference: the page is the same for an agent on any framework, claude-code, codex-cli or gemini-cli.
