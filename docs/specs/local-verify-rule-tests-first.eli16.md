# Rule tests first in every full run — Plain-English Overview

## The problem in one breath

A handful of our tests check a rule about the whole codebase, not a piece of code: "the number of silent fallbacks must not go up", "every spec that names a feature ladder must name a real one". They run in under a second. Yet when a change breaks one, we only find out about 20 minutes into a full test run on a shared machine. In nine days at the end of November 2026, four such tests failed 45 full runs.

## What already exists

Before a change is pushed, a quick check on the author's own machine will run a short named list of these rule tests (that part is in a separate pull request, 4123). It catches most cases.

It cannot catch one case: two changes that are each fine alone but break a rule together. One adds a fallback and stays inside the allowed count; another does the same; merged, the count is one too many. Only the test line sees the merged result.

The full run also has an early step called the focused preflight, which runs tests connected to the changed files before the long run starts. It picks tests by following imports, and rule tests import nothing a change touches, so it never picks them.

## What this adds

A second early step in every full run of a pull request: after the build and the lint, and before the long test run takes its place in the queue, run the same short list of rule tests on the merged code.

## The new pieces

- **The step.** It reads the list from the merged code, runs at most twelve files, and takes a few seconds.
- **A three-way switch:** off, watch, enforce. In watch mode it records what it saw and the full run goes ahead regardless. In enforce mode, if the same rule test fails twice in a row with no other errors, the run ends there and says which rule broke.
- **A record of each result,** including which machine ran it and, in watch mode, whether the long run later agreed.

## The safeguards

**It can never pass a change.** A change still needs every part of the full run to be green. This step can only end a failing run sooner.

**One odd failure does not end a run.** It takes the same test failing twice in a row, cleanly. A timeout, a crash or a single failure followed by a pass all mean the full run goes ahead as usual.

**It cannot be dodged or abused through the list.** A change that removes a test from the list only loses the early stop for itself; the test still runs in the full run. Any edit to the list is recorded.

**A disputed early stop gets a full run.** If the same version of a change is offered again, it gets the complete run with this step skipped. The step never ends a run early twice for the same version.

**It ships switched off, and the first mode turned on is watch.** It is switched to enforce only after at least twenty early failures in watch mode have all been confirmed by the long run, with none contradicted.

## What ships when

Watch mode first, on our own test line, by Wednesday 2 December 2026. Enforce mode later, on the evidence from watch mode. Turning it off is one setting.

## What you actually need to decide

Nothing. This changes how quickly a failing run ends, not what is allowed to merge. The session that owns the test line reviews and builds it.

**A repair after review (5 December).** The first version shared one "skip it on the retry" marker with the older focused preflight step. So if the new rule-test step hit a setup problem, the automatic retry also switched off the focused preflight, and the reverse. A reviewer caught it before it merged. Each step now has its own marker, and a retry only skips the step that actually had the problem.
