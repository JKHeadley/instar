# The guides say that a report stays on this machine: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, read in the shipped texts, the guides for agents say that every report goes to the maintainers by itself, while the program keeps it on the machine. — surface: instructions for agents and the receipt of a report.

Tier 1. Runtime file: src/data/reportsGuideLines.ts, src/scaffold/templates.ts, src/commands/init.ts, src/core/PostUpdateMigrator.ts, src/core/feedbackReceipt.ts, src/server/routes.ts, src/core/FeatureDefinitions.ts, src/server/CapabilityIndex.ts, src/monitoring/CorrectionLoopDriver.ts, src/cli.ts, skills/instar-feedback/SKILL.md, .claude/skills/setup-wizard/SKILL.md, README.md. Test file: tests/unit/reports-guides.test.ts, tests/unit/feedback-receipt.test.ts, tests/unit/feedback-routes.test.ts, tests/unit/CorrectionLoopDriver.test.ts, tests/e2e/feedback-receipt-alive.test.ts.

- **Harm removed.** An agent can write down a fault of Instar as a report. Since an earlier change such a report stays on the machine. The guides still say that it goes to the maintainers by itself, and the answer to a new report says that forwarding will be tried again later. So agents tell their owners something that is not true.
- **Smallest change.** The wrong sentences are replaced by one true statement, the same everywhere: the report stays on this machine and is not sent to the Instar maintainers. The receipt says the same.
- **Left out on purpose.** What is sent, and when, does not change. The route for trying again and its scheduled job stay as they are. If a later change lets an owner send a single report, these sentences have to change with it, to one that holds for both cases.
- **Over-block and under-block.** An owner who edited one of the old lines keeps it, with the old statement in it. An owner's own text is never changed.
- **Failure.** If a guide cannot be read or written during the update, the update notes the error and goes on; the next update tries again.
- **Does the server wait?** No. The texts are replaced during the ordinary update.
- **Layer and authority.** No authority changes. Whether a report may be sent is decided where it was before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine corrects its own copy of the guides when it is updated. Nothing is passed on to another machine.
- **External surfaces.** The setup guide's last question, the README and the list of skills say it in the same words. No new screen and no new message.
- **Rollback.** Reverting brings the old texts back for new installations. Agents that were already updated keep the corrected lines, which stay true.
- LIVE: on with the installation

## Seen before

- **Searched:** all texts that an agent or an owner reads about reports: the instructions of a new agent, both feedback skills, the setup guide, the feature list, the README, the pages of the site, the receipt, and the question an owner gets when an agent proposes a report.
- **Found:** the same wrong statement in each of them, in different words.
- **Changed:** each place, and for existing agents the nine lines that an earlier version wrote into their own files.

## Constitution check

Two completed runs, 113 standards each: the second because one line was added to the guides after the first. One possible point in each, both answered here; the code stays.

- **Must a later builder remember to change these sentences?** Not from memory. The change that would let an owner send a report has a written order, and that order already names this file, today's lines as the old ones, and a sentence that holds for both cases. Until then nothing can become untrue by itself, because no part of the program can record a yes today.
- **Why does the list keep only the newest 1000 reports?** This change does not set that limit; it was there before. The guide says "the newest reports", so an agent does not promise more than the list holds.

## Framework generality

The same texts go to every framework: the skill is corrected in the places of all three.
