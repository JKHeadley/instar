- **Harm:** a person writes that the agent should work on a certain thing for a certain number of hours. The instructions told the agent to list the plan and to ask whether it shall proceed. Until the person answered, nothing happened; whoever had gone away lost the hours. The copies read by codex-cli said the same. And when the time was over, the notice told the person to ask again, although nothing was waiting for that. Read in the shipped files on 26 December 2026.
- **Smallest change:** five lines of one instruction file, the same five lines in the copies for codex-cli, two lines of one notice, and updater steps that replace exactly these lines where they are still untouched.
- **Left out on purpose:** when a run stops, the list of tasks, the duration, the emergency stop, what counts as done, and the question itself wherever the order is not clear.

# Side-Effects Review — Group: a clear order to work alone starts at once, in every copy of the instructions, and the time-limit notice says only that work stopped

**Version / slug:** `group-a-clear-order-needs-no-second-yes`

**Change class:** correction — corrects: observed: on 26 December 2026, in the instructions and the stop hook as shipped, the skill for working alone asked for a confirmation also after an order that named the work and the time, and the notice at the time limit invited the person to ask again — surface: the instructions an agent follows before it works alone, and the notice in the conversation when the time is over.

## Summary of the change

SKILL.md: a direct request of the operator with a clear scope and a bounded duration satisfies the confirmation gate; proposals of the agent, incomplete, quoted or forwarded orders and an explicit wish to be asked do not. PostUpdateMigrator replaces the five former lines as whole lines, each by itself; the shared list of sentences carries the same five to the canonical copy and the copy for codex-cli and renews their mark. The stop hook ends both notices about the time limit after saying that the run stopped, and the updater replaces exactly these two lines in an installed hook and keeps its mode. Tier 1.

## Composition

The single member is upgrades/side-effects/a-clear-order-needs-no-second-yes.md, with its plain record upgrades/side-effects/a-clear-order-needs-no-second-yes.eli16.md and its release fragment upgrades/next/a-clear-order-needs-no-second-yes.md.

## Decision-point inventory

The gate stays with the person. What changes is what counts as their word: the order itself, if it is direct and complete.

## 1. Over-block

Nothing new is refused.

## 2. Under-block

An agent that misreads a vague message as a clear order would start too early. The instructions name the cases in which the question stays, and a stop ends the run.

## 3. Level-of-abstraction fit

Simplest sound route: the instruction file, because the question came from there; no program asked for it.

## Framework generality

claude-code sessions read the instruction file itself, codex-cli sessions read their own copy. Both say the same after this change.

## 4. Signal and authority

The person decides, as before. A direct and complete order of the person counts as the decision; words of an agent, quoted or forwarded words do not. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

Whether a message is a clear order is judged by the agent in the conversation, as it was judged before what the person had asked for. No program and no list of words decides it. The instructions name the cases in which the question stays. No model call is added.

## 5. Interactions

A line you extended yourself is not touched, so such a file can hold the former question in that place beside the new gate. Not beside another change of the same block of the updater.

## 6. External surfaces

The words an agent follows before it starts to work alone, and one notice in the conversation when its time is over. No page, route or setting changes.

## 6b. Operator-surface quality

The changed file src/core/approvalWhereRequiredSkillText.ts is matched by its name. It is a table of sentences in the instructions an agent reads, not a page. (1) Primary action: there is none to lead with, because no page, card or button is drawn from it. (2) Raw internals: none reach a person. (3) Destructive actions: none are added. (4) Plain language: the one sentence a person can read in the conversation is "Starting now. The stop hook keeps me working until all tasks are done or the 8 hours are over.", and it fits a phone.

## Agent proposes, operator approves

The file is also matched as an approval surface by its name. No approval page, form or stored permission changes, so there is no pre-filled request here and no authority statement written by the server. What changes is when the agent asks: an operator who has ordered the work with a clear scope and duration has already decided. When the agent proposes the work itself, the operator still approves the proposal before it starts, and never has to write it.

## 6c. Delight the user

The changed file src/core/approvalWhereRequiredSkillText.ts is matched by its name. It holds a table of sentences for the updater and draws no page, card or button.

- Screenshots: no visible change — the table replaces sentences in the instructions an agent reads; no page, card or button is drawn from it

## 7. Multi-machine posture

Every machine updates its own copies when it takes the new version.

## 8. Rollback cost

Revert the commit. Files that were already updated keep the new words until a later version changes them.

## Conclusion

A clear order is a yes, an unclear one is still a question, and a stop is told as a stop. Read in the shipped files and tried with the updater on the real former files on 26 December 2026. How often an agent still asks was not measured.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A run ends as before: with its tasks, with its time or with a stop.

## Evidence pointers

tests/unit/PostUpdateMigrator-autonomousHookPath.test.ts, tests/unit/approval-where-required-skill-text.test.ts and tests/unit/autonomous-stop-hook-notify.test.ts. Read in the shipped files and tried with the updater on the real former files on 26 December 2026. How often an agent still asks was not measured.

## Seen before

- **Searched:** the instruction file, its copies, the stop hook, every place that installs or updates them, their tests and open changes.
- **Found:** the question stood in five lines, in the copies as well; the invitation stood in both notices about the time limit.
- **Not a repeat:** earlier changes to these files concern the end of a run and work across borders, not its beginning and not these words.

## Constitution check

The program compared this record with 113 rules. It named two possible points and no certain fault:

- **Every Authorization Is a Candidate Standing Grant.** An order without a duration still leads to one question. Right as far as it goes: a run whose end is certain from the task alone could do without it. Today the program would take four hours in that case without the person having heard of it, and a question about the time is fairer than that. The needless question, the second yes after a complete order, is gone.
- **Work Stops on Its Exit Test, Never the Clock.** The time limit of a run is not made here and not changed here. The run asks its exit test first; the limit is the length the person gave. This change only corrects the sentence that follows it, which now says plainly that the work stopped.

What this record does not prove: that an agent follows the words. After the installation one clear and one incomplete order are given in a test conversation, and only then does this count as done.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the code. No Security Stalls read two of the three parts alone before.

**Verdict:** PASS on the code of all three parts together, on 26 December 2026, by reading the whole change beside the former files (message 4f6e6d65-5e80-45e7-a5b7-3941f40e0491). The proof is the runs named in this record, not this reading.

1. The same sentence stands word for word in the instruction file, in the updater and in the list for the copies.
2. Only a direct order with a clear scope and a bounded duration counts as the confirmation. Proposals, incomplete, quoted and forwarded orders keep the question. If several pieces of work are open and it is unclear which one is meant, the question stays.
3. Every replacement hits only the exact shipped line. A second run changes nothing. An agent's own wording, own paragraphs and line endings stay.
4. Both notices about the time limit now end after saying that the run stopped. When a run stops was not changed.
5. The change starts no server.
