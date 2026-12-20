# Side-effects review for the offline relationship replay

**Change class:** no-behaviour-change — offline evaluation only

## Summary of the change

The Python command prepares trials or grades recorded answers. The examples use invented contacts and a fixed clock. No production job invokes the command.

## Decision-point inventory

Only the operator supplies paths. Trial answers can request their own fixture and submit a final answer. The interpreter records all other requests as refusals.

## 1. Over-block

A valid pack above four MiB needs splitting. Duplicate keys and unknown actions fail validation.

## 2. Under-block

People can see the example answers. Imported costs and transcripts can be inaccurate. These fixtures cannot prove a model retained private context.

## 3. Level-of-abstraction fit

The comparison runs in an offline command. No service, account selection or job schedule changes.

## 4. Signal and authority

The report supplies observations only. It never authorizes adoption or acts on the graded instructions.

## 4b. Judgment-point check

The fixed rubric compares identifiers and records disagreement. A person evaluates whether the examples represent the actual task.

## 5. Interactions

The test wrappers run the Python suites in isolation. No external process receives an instruction from a saved answer.

## 6. External surfaces

The command reads local input files and prints JSON. Operators must choose where to store the output because plans contain the supplied text.

## 6b. Operator-surface quality

The example commands explain the required input files. Malformed data produces a short refusal without repeating its contents.

## 6c. Delight the user

A developer can see disagreement between repeated trials alongside the comparison.

## 7. Multi-machine posture

Each invocation reads its local files. It shares no queue, credentials or state with another machine.

## 8. Rollback cost

Revert the new files. No migration or persistent state needs reversal.

## Conclusion

The comparison can run independently of the agent. Public cases provide development evidence only.

## Evidence pointers

See tests/context-replay/test_context_replay.py and the three context-replay.test.ts wrappers.

## Composition

The single member is upgrades/side-effects/offline-relationship-replay.md.

## Second-pass review

**Reviewer:** Ladder Operations

On December 20, 2026, the independent reviewer replayed the nineteen offline checks. Contradictory store availability now fails grading, unreadable stores require explicit status, and repeat comparisons use the same default as the scorer.
