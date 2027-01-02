# Rule tests before every push — Plain-English Overview

## The problem in one breath

Some of our tests do not test a piece of code. They check a rule about the whole repository, for example "the number of silent fallbacks in the source must not go up" or "every spec that names a feature ladder must name a real one". Two of these failed 36 full test runs on 35 different changes in nine days (21 to 29 November 2026), and with two more like them the count was 45. Each takes under a second to run. Each failure was found about 20 minutes into a full run on the shared test machines, and then cost a second full run after a one-line fix.

## What already exists

Before a change is pushed, a quick local check runs the tests that are connected to the changed files. It finds them by following imports: "this test imports that file, and that file changed". It also has a full mode that runs everything, which takes about ten minutes and is rarely used.

The rule tests import nothing from the code a change touches. They read the source tree as text. So the quick check never picks them, however certain they are to fail.

## What this adds

A short named list of rule tests that the quick check now always runs, whatever the imports say. It starts with the four files that caused those 45 failed runs.

## The new pieces

- **The list** (`tests/rule-tests.json`): each entry names one test file and says why it is there.
- **The runner** (`scripts/pre-push-rule-tests.mjs`): runs the listed files before the push and stops the push if one of them fails, naming the file and how to re-run it.
- **One line in the pre-push hook** that calls the runner.
- **A ranking report** (`scripts/rule-test-candidates.mjs`): reads the test machines' run journal and ranks test files by how many different changes they failed, marking which are already on the list. It is how the list is kept honest: a file that fails many different changes is either an unreliable test to repair or a rule test to add.

## The safeguards

**It checks what the full run will check (changed 7 Dec 2026, CMT-2925).** The first version read the list from the author's own branch and ran it on the author's own copy. From 3 to 5 December, 25 full runs still failed a listed rule: in 20 the branch was older than the rule's place on the list, so the rule never ran, and in 4 of the other 5 the branch was 1 to 88 changes behind main, so the rule passed alone and failed once combined. Now the list is main's list together with the branch's, the tests run on the change combined with the newest main, and a branch that no longer combines cleanly is stopped with "rebase first".

**Its temporary copy leaves out three folders (changed 1 Jan 2027).** When the check needs a temporary copy of the combined change, it leaves out only the folders with side-effects reviews, development decisions and development traces. The upcoming release notes stay in the copy. A test refuses a listed rule test that names one of these folders. It reads only the text of the listed files, so it can miss a helper that reads a record or a test that walks the whole tree.

**It does not wave a push through without an answer.** The first version let the push go when the list was unreadable or the runner stopped without a result, and the 25th of those runs was one of these. Now every way of not reaching an answer stops the push and says why, in plain words. The skip switch below is the deliberate way past it.

**It cannot silently run nothing.** A bad entry in the list is reported by name, and a test checks that every listed file exists and is not on the quick check's own exclusion list.

**It can be skipped on purpose.** `INSTAR_PRE_PUSH_RULES_SKIP=1` skips only this step, and the existing skip-everything switch still skips it too.

**The report decides nothing.** The ranking prints a table for a person or agent to read. It adds no file to the list by itself.

## What ships when

All of it in one small change. Nothing in the running agent changes: this affects only what happens on a developer machine at push time.

The earlier known limit (a rule broken only when a change is combined with a newer main) is closed by the combined check above. A change pushed with every check skipped is still caught only by the full run.

## What you actually need to decide

Nothing. This is a small, reversible developer-tooling change. It was approved to build by the Chief of Staff session on 29 November 2026 after the failure counts above were measured.
