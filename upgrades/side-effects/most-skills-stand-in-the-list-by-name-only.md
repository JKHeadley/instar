# Most skills stand in the list by name only: side effects

**Change class:** correction — corrects: observed: on 27 December 2026 the list of skills with all descriptions made the first request about 7,000 tokens larger than needed at the start of every Claude session of a test agent, used or not — surface: the start of every Claude Code session of an agent

Tier 1. Runtime file: src/core/skillListNames.ts (new), src/core/PostUpdateMigrator.ts, src/commands/init.ts. Test file: tests/unit/skill-list-names.test.ts (new), tests/integration/install-agent-init.test.ts.

- **Harm removed.** Every Claude session began by reading the descriptions of all skills, used or not. On a test agent that made the first request about 7,000 tokens larger, 11 percent.
- **Smallest change.** The settings name most skills "name-only". Eleven keep their description by the fixed list, and any of ours whose description sets a rule, today one: six of the eleven are for work that a session should think of by itself, and five have a description that forbids or warns. A description of an Instar skill that forbids something or says who may start it is never shortened away.
- **Left out on purpose.** Removing any skill, a new page or setting of our own, and the skills of a marketplace plugin, which this setting does not cover.
- **Over-block and under-block.** A skill whose name says little may be overlooked. In the trial it did not happen. One word in the settings gives a skill its description back.
- **Failure.** If the settings or the config cannot be read, nothing is written and nothing counts as done; the next update tries again.
- **Does the server wait?** No. It runs during an update and when an agent is made, never in the running server.
- **Layer and authority.** No permission changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine has its own settings file and gets the names once with its own update.
- **External surfaces.** None. The setting belongs to Claude Code.
- **Rollback.** Revert the commit. The block stays in the settings of agents that have it; take it out there to see the descriptions again.
- LIVE: on with the installation; each session has it from its next start

## Seen before

- **Searched:** the settings an agent gets, the updater, and the settings Claude Code offers for this list.
- **Found:** nothing of ours wrote this setting before.
- **Differs:** first of its kind; it uses the setting that Claude Code has.

## Constitution check

One completed run, 113 standards, three possible points, all answered here.

- **Is a fixed list of descriptions enough? A skill with a name that says little could be overlooked.** True, and named under the limits. The list was read once from end to end: a skill whose description forbids or warns keeps it, and so does one that a session must think of by itself. For any other skill one word in the settings gives the description back. A choice made anew at each start would cost a model call at every start, which is what this change removes.
- **Must somebody remember to add a new skill?** Only to make it shorter. A new skill that is not in the list appears with its whole description, as today, so nothing is lost by forgetting. Shortening a skill by program without reading what its description forbids would be the worse fault.
- **The mark does not prove that the owner took the names out.** Right: it says "written once", and the text says so. After a repair of a damaged file the names are missing and are not written again. The agent then starts as it did before this change, with all descriptions; nothing else follows from it.

## Framework generality

For claude-code only. An agent that runs only codex-cli is skipped, as the whole step is.
