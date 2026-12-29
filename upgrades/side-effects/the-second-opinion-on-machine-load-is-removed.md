# The second opinion on machine load is removed: side effects

**Change class:** correction — corrects: observed: in December 2026 the grades of this second opinion showed that it was right no more often than a fixed answer, and nothing in the program read it — surface: the second opinion on machine load, its summary, and its paragraph in the instructions of agents

Tier 1. Runtime file: src/core/MachineLoadAssessor.ts, src/commands/server.ts, src/core/PostUpdateMigrator.ts, src/core/devGatedFeatures.ts, src/core/types.ts, src/data/feature-ladders.json, src/scaffold/templates.ts, src/server/CapabilityIndex.ts, src/server/routes.ts, scripts/framework-name-ratchet-baseline.json, four pages of the documentation. Test file: tests/unit/PostUpdateMigrator-retire-staged-features.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/integration/jev-circles-shadow-routes.test.ts; removed with the check: tests/unit/machine-load-assessor.test.ts, tests/integration/machine-load-assessment-routes.test.ts, tests/e2e/machine-load-assessment-lifecycle.test.ts.

- **Harm removed.** The server asked a model again and again how busy a machine is, and nothing used the answer. The answer was right no more often than always saying that the machine is healthy. The question cost model use, and every agent carried a paragraph about it in its instructions.
- **Smallest change.** Only a removal: the check, its start, its route, its setting, its entries in the lists, its paragraph and its tests. No replacement is built.
- **Left out on purpose.** The script that measures the load of a machine, every rule that chooses a machine, and old log files. The aim behind the second opinion, an intelligent look at how busy a machine is before a session moves, stays open with its project. This removal does not close it.
- **Over-block and under-block.** Over-block and under-block: which paragraph is taken out of the instructions.
- **Failure.** If an instruction file cannot be written, the paragraph stays and the update reports the error. The next update tries again.
- **Does the server wait?** No. The server has one regular check less.
- **Layer and authority.** No authority changes. The second opinion never decided anything. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine removes its own part when it is updated. Nothing is exchanged between machines, so different versions can run side by side.
- **External surfaces.** The route `/load-assessment/summary` answers 404. The instructions of agents get shorter by one paragraph.
- **Rollback.** Reverting the commit brings the check and its paragraph back with the next update. No record is lost.
- LIVE: on with the installation

## Seen before

- **Searched:** every place that starts the check, reads its answer, or names it in code, instructions, lists, tests and pages.
- **Found:** no program read the label, and no decision used it.
- **Reused:** the way an earlier retired paragraph already leaves the instructions of agents: only when its text is exactly the delivered one. That way now knows both retired paragraphs.
- **Also corrected:** a paragraph that an agent got with its first instructions stood directly before the next heading. The way of before took such a paragraph for an edited one; now it recognizes it, and so the earlier retired paragraph also leaves instruction files that were made from the template.

## Constitution check

One completed run on 29 December 2026, 113 standards, two possible points, both answered.

- **Why does an edited paragraph stay?** Because somebody wrote in it. The update cannot know which words matter to the agent, and a deleted sentence would be lost. It names the paragraph in its report, and the agent that reads the report can take it out itself; no person has to do it. A paragraph with the delivered text, which is the usual case, goes by itself.
- **Is the look after the installation left open?** The update reports by itself for each file whether the paragraph was removed or kept, and it looks again at every update. Nothing has to be remembered for that.

## Framework generality

The paragraph leaves CLAUDE.md as well as the files for Codex and Gemini.
