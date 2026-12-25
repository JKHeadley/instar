- **Harm:** the job that sends stored feedback again counted what it had tried and called it "forwarded". Two reports show failed tries that were announced as arrived. The owner and the agent then believe that a report reached the maintainers although it is still lying there.
- **Smallest change:** the sentence names both numbers: how many arrived and how many were tried. A refusal of the server ends the job as failed. Existing agents get the script only where the old one stands there unchanged.
- **Left out on purpose:** the sending itself, its limits and its times. The server already reports both numbers.

# Side-Effects Review — Group: the feedback retry says how many reports arrived

**Version / slug:** `group-the-feedback-retry-says-how-many-arrived`

**Change class:** correction — corrects: observed: two reports (8406d550, 389ebd00) showed failed feedback retries announced as forwarded — surface: src/commands/init.ts

## Summary of the change

The feedback retry job prints arrived and tried reports and fails on a refusal. Tier 1, two runtime files, one list entry.

## Composition

The single member is upgrades/side-effects/the-feedback-retry-says-how-many-arrived.md, with its plain record upgrades/side-effects/the-feedback-retry-says-how-many-arrived.eli16.md and its release fragment upgrades/next/the-feedback-retry-says-how-many-arrived.md.

## Decision-point inventory

None added. The updater list gets one entry.

## 1. Over-block

An agent whose old script differs by one character keeps the old one.

## 2. Under-block

The sentence does not say how many reports are still waiting.

## 3. Level-of-abstraction fit

Simplest sound route: both numbers were there; only the script chose the wrong one.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: the script runs in the shell and uses no model.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

It stands on the change for the two other job scripts and uses its list. The job is not paused for failed sendings, only for refusals of its own server.

## 6. External surfaces

The sentence of the job is longer and true. A refusal of the server now counts as a failed run.

## 7. Multi-machine posture

Each machine retries its own stored feedback and repairs its own list of jobs, as before.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A try is no longer called an arrival. Two reports. How often the sentence was wrong over all agents is not known.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Evidence pointers

tests/unit/job-script-reports.test.ts. Two reports. How often the sentence was wrong over all agents is not known.

## Seen before

- **Searched:** the history of this job, the code that retries, and open changes that touch both files.
- **Found:** the log of the server already names both numbers. Only the job used the wrong one.
- **Differs:** the updater list made for two other jobs gets one more entry; nothing else is added.

## Constitution check

One completed run, 112 standards, two possible points. They are answered here; the code stays.

- **Do all existing agents get it?** All whose script is the shipped one. A script that differs has been edited by its owner, and the updater never overwrites such a one. That is the rule of this step for all shipped scripts.
- **Was the failure really reproduced?** Yes. The verification lines say so: the tests run the old script in the shell and fail, joined with the change it stands on. The reader reads the code and runs no tests.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. Ladder Operations agreed to this reading beforehand.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. The server returns the tried and the arrived reports; the sentence uses both under their own names.
2. The old script in the updater equals the shipped one on main, byte for byte.
3. Feedback is configured on every agent, so a refusal is a real fault and may fail the job.
