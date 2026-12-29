- **Harm:** the server asked a model again and again how busy a machine is, and nothing used the answer. The answer was right no more often than always saying that the machine is healthy. The question cost model use, and every agent carried a paragraph about it in its instructions.
- **Smallest change:** only a removal: the check, its start, its route, its setting, its entries in the lists, its paragraph and its tests. No replacement is built.
- **Left out on purpose:** the script that measures the load of a machine, every rule that chooses a machine, and old log files. The aim behind the second opinion, an intelligent look at how busy a machine is before a session moves, stays open with its project. This removal does not close it.

# Side-Effects Review — Group: the second opinion on machine load is removed

**Version / slug:** `group-the-second-opinion-on-machine-load-is-removed`

**Change class:** correction — corrects: observed: in December 2026 the grades of this second opinion showed that it was right no more often than a fixed answer, and nothing in the program read it — surface: the second opinion on machine load, its summary, and its paragraph in the instructions of agents

## Summary of the change

MachineLoadAssessor and everything that started, showed, listed or described it is removed. stripRetiredCard in PostUpdateMigrator.ts, until now for one retired paragraph, takes any of a list of them. It compares exactly one line, and accepts an empty line, a heading or the end of the file after it. The earlier retired paragraph therefore now also leaves files that were made from the template. The list that counts engine names in the source goes down by one, because the removed start named one.

## Composition

The single member is upgrades/side-effects/the-second-opinion-on-machine-load-is-removed.md, with its plain record upgrades/side-effects/the-second-opinion-on-machine-load-is-removed.eli16.md and its release fragment upgrades/next/the-second-opinion-on-machine-load-is-removed.md.

## Decision-point inventory

Whether a paragraph in an instruction file may be removed: its heading and its text are exactly the delivered ones, and it ends where the delivered one ended.

## 1. Over-block

A paragraph that was changed by a single character stays, although it describes something that is gone. The update names it, so that it can be taken out by hand.

## 2. Under-block

A setting for the check that stands in the configuration of an agent stays there, and nothing reads it any more. Older dated design pages still name the check.

## 3. Level-of-abstraction fit

Simplest sound route: the removal of the paragraph uses the update step that already removes such paragraphs.

## Framework generality

The paragraph leaves CLAUDE.md as well as the files for Codex and Gemini.

## 4. Signal and authority

No authority changes. The second opinion never decided anything. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The page about the health of machines keeps its rule for this check; nothing feeds it any more. Other changes of the update step can go beside this one, if the joined version runs all tests of that step.

## 6. External surfaces

The route `/load-assessment/summary` answers 404. The instructions of agents get shorter by one paragraph.

## 7. Multi-machine posture

Each machine removes its own part when it is updated. Nothing is exchanged between machines, so different versions can run side by side.

## 8. Rollback cost

Reverting the commit brings the check and its paragraph back with the next update. No record is lost.

## Conclusion

A question whose answer nobody used is no longer asked. To be looked at after the installation: whether the paragraph is gone from the instructions of updated agents, and whether an edited one was kept and named.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new starts by itself. One thing that did is removed.

## Evidence pointers

tests/unit/PostUpdateMigrator-retire-staged-features.test.ts, tests/unit/feature-delivery-completeness.test.ts, tests/integration/jev-circles-shadow-routes.test.ts; removed with the check: tests/unit/machine-load-assessor.test.ts, tests/integration/machine-load-assessment-routes.test.ts, tests/e2e/machine-load-assessment-lifecycle.test.ts. To be looked at after the installation: whether the paragraph is gone from the instructions of updated agents, and whether an edited one was kept and named.

## Seen before

- **Searched:** every place that starts the check, reads its answer, or names it in code, instructions, lists, tests and pages.
- **Found:** no program read the label, and no decision used it.
- **Reused:** the way an earlier retired paragraph already leaves the instructions of agents: only when its text is exactly the delivered one. That way now knows both retired paragraphs.
- **Also corrected:** a paragraph that an agent got with its first instructions stood directly before the next heading. The way of before took such a paragraph for an edited one; now it recognizes it, and so the earlier retired paragraph also leaves instruction files that were made from the template.

## Constitution check

One completed run on 29 December 2026, 113 standards, two possible points, both answered.

- **Why does an edited paragraph stay?** Because somebody wrote in it. The update cannot know which words matter to the agent, and a deleted sentence would be lost. It names the paragraph in its report, and the agent that reads the report can take it out itself; no person has to do it. A paragraph with the delivered text, which is the usual case, goes by itself.
- **Is the look after the installation left open?** The update reports by itself for each file whether the paragraph was removed or kept, and it looks again at every update. Nothing has to be remembered for that.

## Second-pass review

**Reviewer:** Claude Builder Four for the code and Jev for the meaning, two sessions that did not write the change, on 29 December 2026.

**Verdict:** PASS on the code

1. The first reading of the code found one fault: a paragraph that came with an agent's first instructions stood directly before the next heading, was taken for an edited one, and stayed. It is repaired and has a case of its own, which fails without the repair.
2. The second reading passed. An edited or extended paragraph stays and is named, and the paragraph after a removed one stays whole.
3. The reading of the meaning passed: nothing used the label, and the aim behind it stays open with its project.
4. This is a reading. The test runs are listed apart.
