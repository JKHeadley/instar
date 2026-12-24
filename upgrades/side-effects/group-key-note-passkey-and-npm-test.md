# Side-Effects Review — Group: three small repairs

**Version / slug:** `group-key-note-passkey-and-npm-test`

**Change class:** correction — corrects: observed: in seven days the command guard refused 126 commands of one agent for a substitution, two of the six readable ones notes beside the key read its own instructions prescribe; on 24 December 2026 two misses in the clean-up of the passkey proof were recorded without the call that failed; and one test file needed a second try in two full checks within 24 hours — surface: the command guard's pull request check, the clean-up error text of the passkey proof, and one test file

1. **Harm, one per member:** in seven days the command guard refused 126 commands of one agent for a substitution; of the six refusals that could be read, two were plain notes beside the key read every session is given. The passkey proof test missed twice within 12 minutes in its clean-up, and the result named no call. One test file needed a second try in two full checks of main within 24 hours; the second one ordered a further full check of about 35 minutes.
2. **Smallest change:** one fixed line is read as a plain word in one check; two places add a fixed text that exists already; one test file uses an existing helper.
3. **Left out:** each member's own list is in its section below. Nothing was added for the grouping.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The pull request check reads one fixed key line as a plain word | group-key-note-passkey-and-npm-test.md | upgrades/side-effects/key-note-passkey-and-npm-test.eli16.md |
| Two places that record a clean-up error add the fixed text the sign-in half already records | group-key-note-passkey-and-npm-test.md | upgrades/side-effects/key-note-passkey-and-npm-test.eli16.md |
| One test file writes its fake npm with the shared helper | group-key-note-passkey-and-npm-test.md | upgrades/side-effects/key-note-passkey-and-npm-test.eli16.md |

The three members share no file. Each was read alone by somebody other than its author. They are tested and landed together, so no version with only some of them exists.

## Decision points

- **Why together:** one full test run serves all three. Each can be undone alone, because no file is shared.
- **What was screened:** the three members' whole test lists on this head.
- **Interactions between the members:** none. One is a hook before a command, one an error text, one a test.
- **Which setting removes it?** None.

## Side-effects questions

1. **Over-block:** the guard refuses less often. No other member blocks anything.
2. **Under-block:** the one line that is read as a plain word prints a key and nothing else. One letter different, or a second substitution beside it, and the guard refuses as before.
3. **Level of abstraction:** each repair is in the place that caused the harm.
4. **Signal vs authority:** no authority is added; one existing check is narrower.
5. **Interactions:** see above and each member's section.
6. **External surfaces:** an agent session sees fewer refusals; the result of a passkey check says which call failed.
7. **Multi-machine posture:** the hook is written on each machine by its own update. The error text is made on the machine that runs the check.
8. **Rollback cost:** revert the commit, or one member's files. Nothing stored changes.

## Self-action

unbounded-self-action: n/a. No new loop, timer or retry.

## Class-Closure Declaration

unbounded-self-action: closure n/a, for the reason above.

## Seen before

- **Searched:** each member's cause in source, tests, pull requests and release notes (2026-12-24).
- **Differs:** see each member's section.

## Constitution check

Each change had its one run on 24 December 2026. The passkey clean-up and the npm hint test had no finding; the command guard had one, answered here, with no change of direction:

- **Signal vs. Authority (a text check that blocks merges):** the block exists since before this change and stays. This change adds no authority; it takes one text out of the block.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. Its verdict on the combined commit is given with the hand-in.

## Member: A note beside the prescribed key read is not refused

In seven days the command guard refused 126 commands on one machine for holding a substitution; of the six refusals that could be read, two were plain notes beside the key read that our own instructions give every session.
That one fixed line is now read as a plain word; every other substitution is judged as before.
Left out: notes and scripts written through a here-document, a clock in a note, and any list of allowed commands.

### Summary of the change

Tier 1. In the pull request check of `dangerous-command-guard.sh`, one line replaces the exact text `$(node .instar/scripts/secret-get.mjs authToken --pipe-fd3 3>&1 >/dev/null 2>/dev/null)` with a plain word before the check for substitutions. It stands in both copies that carry this check, the one for new agents and the one written at an update. The setup template has no such check.

### Decision-point inventory

One: does a command that names `gh` hold a substitution that could hide a merge. One fixed text no longer counts as one.

### 1. Over-block

Less than before, and still wide: a note through a here-document, or beside a clock, stays refused.

### 1b. Simplest robust route

Telling sessions to fetch the key in a command of its own was the state until now; the instructions themselves show the joined form. A list of harmless commands would have to be kept and argued about. One fixed text needs neither.

### 2. Under-block

The replaced text prints one key. It holds neither `gh` nor a word for merging, so nothing the guard looks for can vanish with it. After the replacement every later check runs on the rest of the command. A merge behind the key read in the same command stays refused, because the assignment changes the shell's state.

### 3. Level-of-abstraction fit

It stands directly before the check it corrects.

### 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the guard holds a deterministic block on merges. The block stays; one text that cannot be a merge leaves it.

### 4b. Judgment-point check

No judgment by a model is added.

### 5. Interactions

The other checks of the hook read the command from its own variable and see the original text. Only this check's own copy is changed.

### 6. External surfaces

None.

### 6b. Operator-surface quality

Unchanged.

### 6c. Delight the user

Unchanged.

### 7. Multi-machine posture

Each machine writes the hook at its own update. An older machine refuses such notes until then.

### 8. Rollback cost

A revert and an update. Nothing is stored.

### Self-action

None.

### Related work

#4971 let plain pull request reads pass, #4951 literal arguments and named cleanup folders.

### Seen before

Yes. The guard has refused harmless commands of other shapes; those repairs are in #4763, #4920, #4951 and #4971. None covers this line.

### Class-Closure Declaration

unbounded-self-action: n/a, no loop, timer or retry is added.

### Tests

Seven new rows in the table of `dangerous-command-guard-fail-closed.test.ts`, each run against both copies of the real hook. Two notes beside the key read must pass; they are refused on the code before this change. Five must stay refused: a merge behind the key read, the key read as an argument of `gh`, another substitution beside it, a read of another secret, and the same line with one more command inside. No integration or e2e test is added: no route, setting or stored data changes.

### Second-pass review

**Reviewer:** Echo's session for identity and security levels, which owns the guard, not the author. It read the line and the cases that stay refused and passed it: the replacement is exact, and a merge, a further substitution, one more command inside the key read, another secret, or the key read used as an argument still meets the old refusals. It sees no accidental new way through.

### Constitution check

One run at 04:06 Pacific on 24 December on the side-effects record, 111 standards, one advisory finding, no change made.

- **"Signal vs. Authority", a text check that blocks merges:** the block exists since before this change and stays. This change adds no authority; it takes one text out of the block.

## Member: The passkey proof names the call that failed in its clean-up

### Three questions

1. **Harm removed, and how often:** on 24 December 2026 the passkey proof test missed twice within 12 minutes on one test machine (03:31 and 03:43 PT), both times in the clean-up after a good sign-in. The result can say only "signout:Error". Two calls can cause it, and nobody could tell which.
2. **Smallest change:** the two places that record a clean-up error add the same fixed text that the sign-in half of the proof already records.
3. **Left out on purpose:** any longer limit, and any change of the clean-up itself. What to change there is decided when a miss has named its call.

### What is known and what is inferred

- Known: the sign-in half records which browser call failed, with fixed words only; the clean-up half records just the class of the error.
- Known: the last two misses were in the clean-up; the other compared values were right.
- Likely, not proven: clearing the browser's cache ran out of time. This change does not claim to end the misses; it makes the next one readable.

### What changes

- `src/core/PasskeyColdProof.ts`: `teardown.error` reads, for example, `signout:Error:cdp-timeout:Network.clearBrowserCache` instead of `signout:Error`.
- The added text comes from the existing `transportDetailOf`: a known code of the browser helper, or a fixed word such as `unlisted`. Free text of an error is never recorded.
- Four new cases in `tests/unit/passkey-cold-proof-transport-detail.test.ts`.

### 1. Over-block

None: nothing is refused.

### 2. Under-block

An error with an unknown text is recorded as `unlisted`, so its call stays unnamed, as in the sign-in half.

### 3. Level-of-abstraction fit

The place that catches the error is the only one that knows it.

### 4. Signal vs authority compliance

No authority: a text in the result. Outcome, reason and the clean-up itself are unchanged.

### 4b. Judgment-point check

No judgment: a fixed list of known codes.

### 5. Interactions

The outcome is computed without `teardown.error`. The tests that read the clean-up result compare only its two yes/no values.

### 6. External surfaces

The text appears in the answer of the route that starts a proof. It holds fixed words only: no address, no account, no key.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees on a page.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the place where the reason was lost.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine; the result belongs to the machine that ran the proof.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored; the text is only in the answer.

### Seen before

- **Searched:** every reader of the clean-up result in source and tests, and the history of the file
- **Found:** `transportDetailOf`, added for the sign-in half, with its list of known codes
- **Differs:** the clean-up half did not use it.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), who also recommended this change. Asked for on 2026-12-24; the answer is recorded in the pull request's description.

## Member: The npm hint test writes no new program for each case

### Three questions

1. **Harm removed, and how often:** the file needed a second try in two full checks of main within 24 hours (22:26 PT on 23 December 2026 and in the check that ended at 04:28 on 24 December). The second one ordered a further full check of main, about 35 minutes.
2. **Smallest change:** the fake npm is written with the shared helper `writeStandInScript`. Two lines and one import in one test file.
3. **Left out on purpose:** a longer time limit. The call already had 15 seconds at the second miss.

### What is known and what is inferred

- Known: both misses were calls that ended without a status, so the time limit had cut them off. The first had 5 seconds, the second 15.
- Known, measured on 23 December 2026 for the shared helper: macOS scans every new program file at its first start, in one queue for the whole machine. A hard link to a file that was started before is not scanned again.
- Likely, not proven: that wait used up the limit here. Each of the six cases wrote a new program file.

### What changes

- `tests/unit/npm-publish-hold-hint.test.ts`: the fake npm is a hard link to one common script that reads the text of the case from a file beside it.
- Arguments, output and exit code of the fake npm are the same as before. Every expectation is unchanged.

### 1. Over-block

None.

### 2. Under-block

None known. If the common script is started for the first time in this file, one scan remains instead of six.

### 3. Level-of-abstraction fit

The test makes the fake program, so it is the place to choose how.

### 4. Signal vs authority compliance

No authority: a test file only.

### 4b. Judgment-point check

No judgment.

### 5. Interactions

The shared helper is already used by other tests with fake programs.

### 6. External surfaces

None. The real npm is never started: the fake one is still a file that is found first.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

Nothing a person sees.

### Self-action
unbounded-self-action: no loop, timer or retry.

### Simplest robust route
simplestRobustRoute: this is it: the wait is taken away, not given more time.

### 7. Multi-machine posture
machine-local BY DESIGN: the same on every machine; the scan exists on macOS only.

### Team posture
No person's content is involved.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the run logs for this file, its history, and the shared helpers for fake programs
- **Found:** the change of 24 December that raised this limit from 5 to 15 seconds, and the helper of 23 December for new program files
- **Differs:** the limit alone did not help; this uses the helper.

### Second-pass review

**Reviewer:** Ladder Operations (non-author). Asked for on 2026-12-24; the answer is recorded in the pull request's description.
