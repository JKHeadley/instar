# A project the agent stopped restarting no longer says it needs a look: side effects

**Change class:** correction — corrects: observed: the project state label for stopped-retrying read "I stopped retrying: needs a look", asking the owner to look at a stop made by the program itself — surface: PROJECT_STATE_WORDS

Tier 1. Runtime file: src/core/projectStateWords.ts and src/server/CapabilityIndex.ts. Test file: tests/unit/work-projects-read.test.ts and tests/e2e/work-door-project-rows-alive.test.ts.

- **Harm removed.** When the agent stops restarting a project on its own, the Work page showed the label "I stopped retrying: needs a look". Those last words asked the owner to step in even though the stop was made by the program itself and required no owner look.
- **Smallest change.** Change the server wording for the stopped-retrying project state from "I stopped retrying: needs a look" to "I stopped retrying", and update the matching wording in the capability index.
- **Left out on purpose.** The internal state value ("stopped-retrying"), how projects are sorted, the visual mark, and the explanation sentence shown underneath the label all stay as they are. When recent work appears on a project, that still takes precedence over this label. Adding a last-worked date to the label is left out of this change so it stays separate from changes to the project-rows route.
- **Over-block and under-block.** None. Only one display string and its capability-index description change; nothing new is blocked or hidden.
- **Failure.** There is no new failure path. Because the label is a constant lookup on the server, reading projects fails or succeeds exactly as before.
- **Does the server wait?** No. The label is returned in the existing synchronous project-list read with no added work or delay.
- **Layer and authority.** Display wording only. The label grants, blocks, and decides nothing, and never treats an automatic stop as an owner pause. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine serving GET /work/projects or GET /mobile/work/projects uses the server constant from its own installed build. A machine that has not updated yet still serves the older label until it updates; no stored or replicated record changes.
- **External surfaces.** One existing state label in GET /work/projects and GET /mobile/work/projects ("I stopped retrying") and the matching line in /capabilities. No new route, setting, button, or notice.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: To be looked at after the installation: any tracked project in the stopped-retrying state (without recent work taking precedence) shows "I stopped retrying" on the Work page and in GET /work/projects, and /capabilities describes the same label.

## Seen before

- **Searched:** the server state-word table, the capability index, the Work door guides, and the agent awareness notes for Work projects.
- **Found:** the awareness note already used "I stopped retrying", while PROJECT_STATE_WORDS and the capability index still carried ": needs a look".
- **Difference:** both server strings now match the shorter wording without changing state selection, sorting, or the explanation underneath.

## Constitution check

One completed run on 1 January 2027, 113 standards, no possible point named. Nothing was changed for it.

## Framework generality

The same server response and wording are used regardless of which agent framework runs the project.
