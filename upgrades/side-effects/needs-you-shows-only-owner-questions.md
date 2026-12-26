# "Needs you" shows only real questions to the owner, on every agent: side effects

**Change class:** correction — corrects: observed: found by a check of older owner requests, 26 December 2026: the list "Needs you" was limited to real questions only on agents that had switched it on, and every other agent still listed work that an agent does itself — surface: the list "Needs you" in the console and in the app

Tier 1. Runtime file: src/server/routes.ts, src/core/types.ts, src/server/needsRoutes.ts, src/server/ownerNeedsSources.ts, src/data/feature-ladders.json, dashboard/console/needs-model.js. Test file: tests/unit/needs-adapter-c.test.ts, tests/unit/needs-owner-source-adapters.test.ts, tests/unit/needs-read.test.ts, tests/e2e/needs-read-alive.test.ts, tests/e2e/app-approval-disclosure-alive.test.ts.

- **Harm removed.** The list "Needs you" is meant for what only the owner can do. On an ordinary agent it also held things the agent settles itself, so the few real questions stood among many rows that needed nobody. The filter for this existed, but it worked only where somebody had written a setting for it.
- **Smallest change.** The filter counts as on when nothing is set. One line decides that. And because an ordinary agent does not repair a sign-in by itself, a sign-in is left out only where that machine really does.
- **Left out on purpose.** What the filter lets through apart from sign-ins, the old list format for older apps, the rows about copies of repositories, which stay out because an agent can make the copy itself, and a sign-in that was lost without a record of it, which is work of its own.
- **Over-block and under-block.** A repository that an agent can only copy after the owner gives it access would be left out as well. That was so with the filter before; the agent has to ask for the access with a question of its own. When the setting of a machine cannot be read, its sign-in is shown rather than hidden.
- **Failure.** A source that cannot be read is named as "could not check". The rest of the list is shown.
- **Does the server wait?** No. The list is read as before; the setting is in an answer the console already has.
- **Layer and authority.** The list shows and grants nothing. Every approval in it is checked where it was before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reports its own setting for the repair of sign-ins, and the row follows the machine it belongs to. When that setting cannot be read at the moment, a sign-in waiting there may show for the owner until it is read again. A machine with an older version keeps its fuller list until it is updated.
- **External surfaces.** The list "Needs you" gets shorter on agents that never set anything. No new route, field or button.
- **Rollback.** Set needsYou.ownerAdmission.enabled to false and restart the server, or revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place that reads the setting, every source of the list, the console's own rules for its rows, the tests, what has landed on these files, and open changes.
- **Found:** the setting was never written into anybody's settings, so no update step is needed. The console marked every sign-in as work of the agent, whatever the machine was set to do. With the filter on for everybody, a sign-in would have vanished on every machine that does not repair it, and nobody would have done it.
- **Differs:** #3887 took every sign-in out of the list. This change takes that back for machines that do not repair sign-ins by themselves, and two of its cases now name a machine that does.

## Constitution check

One completed run, 113 standards, four possible points, all answered here; the code stays.

- **Is the setting for repair taken as proof that nobody is needed?** It is taken as the answer to who repairs. A repair that stops at a step only a person can do sends its own notice. The record says so under what is not covered.
- **Is that notice only in Telegram?** Yes, and without Telegram nobody is told. That was so before this change, and the record says it openly. This change makes it no wider: with the repair off, watching only, asking first or not reported, the sign-in now stays in the list.
- **Can a copy of a repository need the owner?** Yes, if the agent has no access. The record now says that such a row is left out too, as it was with the filter before, and that the agent has to ask for the access with a question of its own.
- **Does the conclusion promise too much?** It did, and it was changed. The cases show that real questions stay in the list. The replay on a real list held none at that moment, and the record says that it cannot show it.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: the list is the same for each.
