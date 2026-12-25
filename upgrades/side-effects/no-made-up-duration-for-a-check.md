# The Development page promises no made-up duration for a check: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the Development page promised "about 45 min each" for the changes waiting in line, a fixed number that nothing measures — surface: Development page of the dashboard, the rows of waiting and running checks and the answer after a check is asked for

Tier 1. Runtime file: dashboard/console/development-model.js. Test file: tests/unit/console-development.test.ts.

- **Harm removed.** The Development page promises "about 45 min" for every check, in three texts. The number is a constant in the page; nothing measures it. It was seen on a live row on 25 December 2026. A person plans with a time that has no source.
- **Smallest change.** The constant and the promise are gone from the three texts.
- **Left out on purpose.** The state, the place in line and the time a change has been waiting. No other duration takes the place of the old one. The same 45 minutes in the written guide for agents and in docs/specs/console-features/under-the-hood.md, line 235, are known and not part of this change.
- **Over-block and under-block.** Over-block: none, nothing is refused. Under-block: none known on this page.
- **Failure.** No new way to fail. Without a place in line the answer reads "Queued."
- **Does the server wait?** No. This runs in the browser.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The page words what the answering machine reports, as before.
- **External surfaces.** The Development page of the dashboard: the second line of a waiting or running check, and the answer after a check is asked for. No route, request or stored data changes. Who sees it does not change: everybody who may already open this dashboard; nothing is shared with anybody else.
- **Rollback.** Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the constant, its three uses, their callers and tests, open pull requests, waiting changes and the history of the file.
- **Found:** no measurement behind the number, and no open work on it. The guide for agents repeats the number.
- **Differs:** nothing is replaced; an unsupported claim is removed.

## Constitution check

One completed run, 112 standards, two possible points, both right and answered; the code stays.

- **Who may see or act on this page?** The record now says it: everybody who may already open this dashboard. The change shares nothing and adds no action.
- **Is the change proven on the real surface?** Chrome ran the page code from before and after the change against a running server with its real data, read only. The one change in line showed "about 45 min" before and only its place in line after. What this does not prove is the installed dashboard itself: a look at it after the installation stays owed, and the record does not claim it.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli.
