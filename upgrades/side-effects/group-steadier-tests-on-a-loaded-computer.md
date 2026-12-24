# Side-Effects Review — Group: steadier tests on a loaded computer

**Version / slug:** `group-steadier-tests-on-a-loaded-computer`

**Change class:** no-behaviour-change — tests only: steadier waits in nine test files, one browser per case in a tenth, one shared stand-in script in three more

1. **Harm, one per member:** (1) Nine second tries in checks of main between 16 and 24 December 2026, one in each of nine test files, each because the busy machine was slower than a fixed time written in the test. (2) Six second tries of the browser sign-in tests between 16 and 21 December 2026, each because a browser started right after another one was closed did not come up within 30 seconds. (3) Three second tries in checks of main on 19 December (two) and 21 December 2026, one in each of three test files, each because a freshly written stand-in script did not answer within the limit.
2. **Smallest change:** seven limits go through the helper that already stretches such waits, and two tests wait for the event itself; two browser cases start one browser each instead of two and three; three test files write their stand-in scripts with the helper that other tests already use.
3. **Left out:** the program's own limits; a repeat of the browser start; longer limits for the stand-in scripts, and the two of them that are meant to hang. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Nine tests stretch their waits when the machine is busy | group-steadier-tests-on-a-loaded-computer.md | upgrades/side-effects/steadier-tests-on-a-loaded-computer.eli16.md |
| Two cases load their pages one after the other in one browser | group-steadier-tests-on-a-loaded-computer.md | upgrades/side-effects/steadier-tests-on-a-loaded-computer.eli16.md |
| Three test files write their stand-in scripts through the existing helper | group-steadier-tests-on-a-loaded-computer.md | upgrades/side-effects/steadier-tests-on-a-loaded-computer.eli16.md |

The three members share no file and change test files only. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one test run serves all. Each can be undone alone, because no file is shared.
- **What was screened:** the members' test lists on this head. One file starts the built program and is therefore left to the run on the landing tree, where the program is built.
- **Interactions between the members:** none.
- **Which setting removes it?** None.

## Framework generality

No program file changes, so nothing differs between claude-code, codex-cli and gemini-cli.

## Side-effects questions

1. **Over-block:** none. Nothing is refused.
2. **Under-block:** a script that really hangs is noticed later than before, at most after 60 seconds; the case is still red.
3. **Level of abstraction:** in the tests that were red, with helpers that exist already.
4. **Signal vs authority:** no authority; test files only.
5. **Interactions:** none between the members. See each member's section.
6. **External surfaces:** none.
7. **Multi-machine posture:** the same on every machine.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored.

## Self-action

None. No program file changes.

## Class-Closure Declaration

unbounded-self-action: closure n/a, no program file changes.

## Seen before

- **Searched:** the second tries of the checks of main since 16 December, by each member's author (2026-12-24).
- **Differs:** see each member's section.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: Nine tests wait for the event, not for a fixed time

### Three questions

1. **Harm removed, and how often:** nine second tries in checks of main, one in each file: pool-stream-roundtrip-alive on 16 December 2026, conversation-graph-normal-cli-owned-boot on 17 December, skill-learning-live on 20 December, skill-learning-retire and physical-effect-lock-provider on 21 December, telegram-origin-production-boot on 22 December, commitment-mutate-roundtrip and deployment-coherence on 23 December, compaction-telegram-context on 24 December. Each time the busy machine was slower than a fixed time written in the test.
2. **Smallest change:** seven limits go through the helper that already stretches such waits (waitDeadlineMs); two tests wait for the event itself, with a limit from the same helper.
3. **Left out on purpose:** the limits of the program itself; cartographer-eventloop-worker, where a longer limit would cost 20 s in every run; feedback-drain-performance, whose short wait is in the program.

### What is known and what is inferred

- Known: two cases of the learned-skill routes got 503 after the 2 s the test allows for a forwarded request; the route answers 503 when that time is over.
- Known: the shared-promise case broke off after the 1.5 s its own client allows.
- Known: the deployment case and the compaction case started a script that was stopped at 15 s; a stopped script has no exit number.
- Known: the lock test ended the helper process and looked once, 30 ms later, whether the lock had noticed.
- Known: the stream test collected messages for 700 ms and then looked for the output message, which had not arrived.
- Known: the start-up test allowed 7 s for a refresh that the program does every five seconds.
- Known: the graph start-up test broke off one request after 10 s.
- Known: the same files were green on their second try each time, with the same code.

### What changes

- `tests/integration/skill-learning-live.test.ts` and `tests/integration/skill-learning-retire.test.ts`: the forwarding limit goes from 2 s to 6 s.
- `tests/integration/commitment-mutate-roundtrip.test.ts`: the limit of the test client goes from 1.5 s to 4.5 s.
- `tests/e2e/deployment-coherence.test.ts`: the limit for the started script goes from 15 s to 60 s.
- `tests/e2e/compaction-telegram-context.test.ts`: the limit for the started script goes from 15 s to 45 s.
- `tests/integration/physical-effect-lock-provider.test.ts`: asks again every 10 ms until the ended helper is noticed, at most 6 s.
- `tests/e2e/pool-stream-roundtrip-alive.test.ts`: ends at the first output message, at most after 15 s, instead of always after 700 ms.
- `tests/e2e/telegram-origin-production-boot.test.ts`: the limit for the refresh goes from 7 s to 21 s.
- `tests/e2e/conversation-graph-normal-cli-owned-boot.test.ts`: the limit for one request goes from 10 s to 30 s.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

A script that really hangs is noticed after up to 60 s instead of 15 s (deployment-coherence) and 45 s instead of 15 s (compaction-telegram-context); a lock that never notices, or a stream that never delivers, after 6 s and 15 s instead of at once. The case is still red.

### 3. Level-of-abstraction fit

In the tests that were red; the helper is shared already.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The cases with an unreachable machine use a closed port and are refused at once, so they do not get slower. The two cases about the 3.2 s of the installed hook itself keep their own limit of 30 s. The stream test no longer always waits its 700 ms: it ends at the first output message.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: If one of the nine misses again, its cause is another one and is read anew.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the second tries of the checks of main since 16 December, the changes of the nine files since then
- **Found:** #5045 and #5054, which did the same for other tests
- **Differs:** neither touched these nine waits.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: Two browser cases start one browser each

### Three questions

1. **Harm removed, and how often:** six second tries of chrome-cdp-relogin-browser in checks of main between 16 and 21 December 2026 (16, 19 twice, 20, 21 twice), each after a browser had not started within 30 s. All six were a start right after another browser was closed in the same case.
2. **Smallest change:** those starts are gone: two cases that started two and three browsers start one each and load the next page with the existing navigateTo.
3. **Left out on purpose:** a repeat of the start, which would keep the lost 30 s, and any change of the program: its log shows none of these.

### What is known and what is inferred

- Known: each of the six misses is "chrome-launch-timeout" at the full limit of 30 s, which is the most the program allows.
- Known: the first start of a case has not missed since 16 December.
- Not known: why Chrome does not come up there. The change takes the start away and does not explain it.

### What changes

- `tests/integration/chrome-cdp-relogin-browser.test.ts`, case "a visible hCaptcha frame reads as captcha; a hidden one does not": one browser, two pages.
- Same file, case "matches one exact chooser leaf and refuses missing, duplicate, and substring collisions": one browser, three pages.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

That a second browser can start on the profile of a closed one is no longer exercised by the first of the two cases; neither case checked it by name.

### 3. Level-of-abstraction fit

In the test that was red.

### 4. Signal vs authority compliance

No authority: test files only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

Each page is a new document, so a page does not see the state of the one before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: If the file misses again with the same words, it is a first start, and the cause is read anew.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** all start timeouts of this file in the run logs since 6 December, the changes of the file since then
- **Found:** #4762, which closes the browser of the warm-up case when its start times out
- **Differs:** it does not lower the number of starts.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: Three test files use the shared stand-in script

### Three questions

1. **Harm removed, and how often:** three checks of main needed a second try within seven days: headless-prompt-off-argv on 19 December 01:55, grok-build-adapter-policy on 19 December 15:27 and codexCapabilities on 21 December 05:48 PT. Each time a freshly written script did not answer within the limit of the program: twice 5 seconds, 5 seconds and 30 seconds.
2. **Smallest change:** the three files write their stand-in scripts with writeStandInScript, the helper of 23 December that eight other test files already use. No limit and no expectation changes.
3. **Left out on purpose:** longer limits, because 30 seconds were once not enough; the two stand-ins of codexCapabilities that are meant to hang; the macOS setting that would switch the check off; other files that write scripts but had no second try.

### What is known and what is inferred

- Known: the messages, and that macOS checks every new executable file at its first start, one after the other for the whole machine.
- Inferred: that this check held the scripts up. The queue on the test machine was not seen at those moments.
- Not covered: the very first use of the shared script in each part of a run is still checked once.

### What changes

- `tests/unit/codexCapabilities.test.ts`, `tests/unit/headless-prompt-off-argv.test.ts` and `tests/unit/grok-build-adapter-policy.test.ts`: the stand-in scripts, as named above.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None new. Every expectation of the three files stays as it is.

### 3. Level-of-abstraction fit

The helper holds the rule; the three files only call it.

### 4. Signal vs authority compliance

No authority: a test file only.

### 5. Interactions

None. Each script keeps its own path, arguments and exit code.

### 6. External surfaces

None. Nothing the owner sees or taps changes.

### Self-action

unbounded-self-action: no repeat; a file is linked instead of written.

### Simplest robust route

simplestRobustRoute: this is it: the existing helper, called where the three files wrote their scripts. No new code.

### 7. Multi-machine posture

machine-local BY DESIGN: the same on every machine.

### Team posture

No person's content is involved.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the test log since 1 December and the history of this file on main
- **Found:** #5018 of 23 December, which brought the helper and moved the first files to it.
- **Differs:** that part stays as it is; only this file is adjusted.

### Constitutional review

The review of the constitution, run once on 24 December 2026 on this record, raised one point: the sentence on the simplest robust route spoke of one file, although three change. Corrected.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
