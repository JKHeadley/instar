# A clear order to work alone starts at once, in every copy of the instructions, and the time-limit notice says only that work stopped: side effects

**Change class:** correction — corrects: observed: on 26 December 2026, in the instructions and the stop hook as shipped, the skill for working alone asked for a confirmation also after an order that named the work and the time, and the notice at the time limit invited the person to ask again — surface: the instructions an agent follows before it works alone, and the notice in the conversation when the time is over.

Tier 1. Runtime file: .claude/skills/autonomous/SKILL.md, .claude/skills/autonomous/hooks/autonomous-stop-hook.sh, src/core/PostUpdateMigrator.ts and src/core/approvalWhereRequiredSkillText.ts. Test file: tests/unit/PostUpdateMigrator-autonomousHookPath.test.ts, tests/unit/approval-where-required-skill-text.test.ts and tests/unit/autonomous-stop-hook-notify.test.ts.

- **Harm removed.** A person writes that the agent should work on a certain thing for a certain number of hours. The instructions told the agent to list the plan and to ask whether it shall proceed. Until the person answered, nothing happened; whoever had gone away lost the hours. The copies read by codex-cli said the same. And when the time was over, the notice told the person to ask again, although nothing was waiting for that. Read in the shipped files on 26 December 2026.
- **Smallest change.** Five lines of one instruction file, the same five lines in the copies for codex-cli, two lines of one notice, and updater steps that replace exactly these lines where they are still untouched.
- **Left out on purpose.** When a run stops, the list of tasks, the duration, the emergency stop, what counts as done, and the question itself wherever the order is not clear.
- **Over-block and under-block.** A person who counted on the second question and gave a clear order gets the start at once. Stopping works at any time, and asking to be asked first keeps the question.
- **Failure.** If the file cannot be read or written during an update, the updater reports it and goes on; the former words then stay.
- **Does the server wait?** No. One wait is gone.
- **Layer and authority.** The person decides, as before. A direct and complete order of the person counts as the decision; words of an agent, quoted or forwarded words do not. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Every machine updates its own copies when it takes the new version.
- **External surfaces.** The words an agent follows before it starts to work alone, and one notice in the conversation when its time is over. No page, route or setting changes.
- **Rollback.** Revert the commit. Files that were already updated keep the new words until a later version changes them.

## Seen before

- **Searched:** the instruction file, its copies, the stop hook, every place that installs or updates them, their tests and open changes.
- **Found:** the question stood in five lines, in the copies as well; the invitation stood in both notices about the time limit.
- **Not a repeat:** earlier changes to these files concern the end of a run and work across borders, not its beginning and not these words.

## Constitution check

The program compared this record with 113 rules. It named two possible points and no certain fault:

- **Every Authorization Is a Candidate Standing Grant.** An order without a duration still leads to one question. Right as far as it goes: a run whose end is certain from the task alone could do without it. Today the program would take four hours in that case without the person having heard of it, and a question about the time is fairer than that. The needless question, the second yes after a complete order, is gone.
- **Work Stops on Its Exit Test, Never the Clock.** The time limit of a run is not made here and not changed here. The run asks its exit test first; the limit is the length the person gave. This change only corrects the sentence that follows it, which now says plainly that the work stopped.

What this record does not prove: that an agent follows the words. After the installation one clear and one incomplete order are given in a test conversation, and only then does this count as done.

## Framework generality

claude-code sessions read the instruction file itself, codex-cli sessions read their own copy. Both say the same after this change.
