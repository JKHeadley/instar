# Side-Effects Review — Group: Preserve owner-only marks when saved sign-ins sync

**Version / slug:** `group-marks-that-stay-and-a-fair-count`

**Change class:** correction — corrects: observed: On 29 December 2026 a trial of the receiving part with invented values showed that a mark written as one dotted name replaced the mark that was already there.; On 1 January 2027 a full test run needed a second try, because a test counted three questions to the stand-in model and expected two. That a later check had run once more is the likely cause, not a proven one. — surface: the receiving side of the exchange of saved sign-ins between the computers of one agent and the tests of the progress notices

1. **Harm, one per member:** (1) A saved sign-in can carry the mark that it belongs to the owner alone, and an arriving list could replace that mark. Nobody was seen to be harmed by it. The current version already writes owner-only marks in the format this update accepts, so those marks continue to sync. (2) A test had to run again, probably after an extra progress check.
2. **Smallest change:** (1) Before anything is stored, the receiver looks at the marks in the batch and leaves out those in an unknown form. Everything else in the batch is stored as before. (2) Two tests now compare the total number of model questions with the number of progress checks that ran.
3. **Left out:** (1) The sending side, the store, the way ordinary entries are stored, the question to the owner and the marks already saved on a computer stay as they are. (2) The program itself. There a later check can still be followed at once by the next one. No effect on a person was seen, and this change does not rule one out.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Preserve owner-only marks when saved sign-ins sync | group-marks-that-stay-and-a-fair-count.md | upgrades/side-effects/marks-that-stay-and-a-fair-count.eli16.md |
| Two tests compare questions with checks | group-marks-that-stay-and-a-fair-count.md | upgrades/side-effects/marks-that-stay-and-a-fair-count.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one keeps a mark that belongs there, the other counts what really happened, and they share no file, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the marks on sign-ins no setting is added. For the two tests no setting is added.

## Side-effects questions

1. **Over-block:** A mark in an unknown form is left out. The rest of the batch is stored. None.
2. **Under-block:** A program that can write to the store on the same computer is not covered by this. It never was. The comparison is a sum, as before. One check that asks twice and another that does not ask at all would cancel each other out.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new authority. A received batch can do less than before, and nothing that was refused is now allowed. The two tests touch no permission. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The older rules for a received batch run first and are unchanged. The handing-out of an entry reads the same nested marks as before. None.
6. **External surfaces:** One line in the own log of the server, with a count and no names; None, only a test changes.
7. **Multi-machine posture:** The rule works on the computer that receives. Computers with different versions go on exchanging everything else. Nothing of the two tests is stored or shared between machines.
8. **Rollback cost:** revert the commit, or one member's files. After a revert nothing has to be cleaned up, because nothing was written in a new form. For the two tests nothing is stored.

## Framework generality

The exchange runs in the server of the agent and is the same for every engine. The two tests do not touch any engine.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the change exactly the four planned cases of 12 fail. With it all 1720 cases of the 153 named files pass.
- In a trial in which the later check looks 20 milliseconds early on purpose, the old form fails in both cases and the new form passes every time. All 116 named files pass on Linux.

## 6b. Operator-surface quality

No page changes for the marks on sign-ins. The two tests show nothing to a person.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. Each batch is cleaned once, when it arrives. Nothing repeats by itself. The two tests repeat nothing.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Preserve owner-only marks when saved sign-ins sync: 2026-12-29 #5645 "A saved sign-in of the owner opens only on the message of the owner".
  - Two tests compare questions with checks: 2026-12-31 #5787 "Three tests give a program start enough time"; 2026-12-31 #5786 "Two tests wait for the event itself".
- **Differs:** The rule that a receiver only ever adds marks was there, but only for the usual nested form. The fixed number two came from the assumption that exactly one later check had run.

## Constitution check

Checked for each change by 1 January 2027 (one check for the marks on sign-ins; one check for the two tests), every run completed; every point is answered in the member's record: One completed check for the marks on sign-ins with three points, all answered in the record, One completed check for the two tests, its one point is answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Preserve owner-only marks when saved sign-ins sync

- **Harm:** a saved sign-in can carry the mark that it belongs to the owner alone. The computers of one agent send each other their saved sign-ins. On 29 December 2026 a review tried the receiving part with invented values: a mark written as one long name with dots replaced the mark that was already there. Nobody was seen to be harmed by it.
- **Smallest change:** before anything is stored, the receiver looks at the marks in the batch and leaves out those in an unknown form. Everything else in the batch is stored as before.
- **Left out on purpose:** the sending side, the store, the way ordinary entries are stored, the question to the owner and the marks already saved on a computer stay as they are. There is no new setting, route, file or timer.

### Summary of the change

src/core/SecretSync.ts cleans the marks of a received batch in one function before the two ways of storing divide. It leaves out marks written as one dotted name, marks whose value is not `true`, and a `true` that names no entry.

### Decision-point inventory

One: has this mark the known form. It is decided by the place and the value alone. No judgment is involved.

### 1. Over-block

A mark in an unknown form is left out. The rest of the batch is stored.

### 2. Under-block

A program that can write to the store on the same computer is not covered by this. It never was.

### 3. Level-of-abstraction fit

Simplest sound route: the receiving side, the one place through which entries from another computer reach the store.

### Framework generality

The exchange runs in the agent's server. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

### 4. Signal and authority

No new authority. A received batch can do less than before, and nothing that was refused is now allowed. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The older rules for a received batch run first and are unchanged. The check for one exact mark and the handing-out of an entry read the same nested marks as before.

### 6. External surfaces

None. No page, no message, no route and no setting. One line in the server's own log, with a count and no names.

### 7. Multi-machine posture

The rule works on the computer that receives. A computer with an older version keeps its old behavior until it is updated. Computers with different versions go on exchanging everything else.

### 8. Rollback cost

Revert the commit. Nothing was written in a new form, so there is nothing to clean up.

### Conclusion

A received batch can add a good mark and can never replace one or take its place. One walk over the marks of a received batch in memory. No model call, no network, no extra reading or writing of the store.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each batch is cleaned once, when it arrives. Nothing repeats by itself.

### Evidence pointers

tests/integration/secret-sync-routes.test.ts. One walk over the marks of a received batch in memory. No model call, no network, no extra reading or writing of the store.

### Seen before

- **Searched:** the exchange between computers, the store, the script that sets the marks, the helper that reads them, every place that hands a received batch on, earlier changes and open pull requests.
- **Found:** the rule "a receiver only ever adds marks" was there, but only for the usual nested form.
- **Reused:** the same way of adding, the same count in the log as for other left-out entries.
- **Not a repeat:** four planned cases fail without the change, each because the stored entries differ from what they should be.
- **Honest limit:** the cases do not try a `true` that stands too high, where only an account or a part is named, nor a single value in place of all marks. That these are left out was checked by reading the code.

### Constitution check

One completed run on 1 January 2027 at 01:05 Pacific, 113 standards, three possible points, all answered.

- **May code alone leave a mark out, and is the input kept (Structure Decides Alone Only on an Exact Match)?** That rule is about the meaning of words a person writes. Here the form of a data field is compared with the one known form, and its neighbor rule (The Body and the Mind) says that "structure may refuse malformed input". Nothing is lost by it: the computer that sent the batch still holds what it sent. The receiving log gets the number and the sender. The names are left out on purpose, because a mark names an account of the owner.
- **Can an entry become open to more people because its mark was left out (least revelation)?** An entry that is already marked on the receiving computer stays marked. That is the repair. If an entry came for the first time with a mark in an unknown form, it would be stored without a mark, the same as an entry sent without one. The current version holds the marks nested and sends them that way. A good mark that comes later is now added, which a false one in its place prevented before.
- **Who may see or use an entry when several people use one agent (An Instar Agent Always Serves a Team)?** The same as before. The change gives nobody access: no page, route or phone of a team member is touched, and entries are exchanged only between the agent's own computers. A marked entry still needs the owner's own message.

### Second-pass review

**Reviewer:** Identity and Security Levels for the code. Claude Builder Two wrote the change.

**Verdict:** CODE PASS by Identity and Security Levels on 1 January 2027, in two steps.

1. The first form left out marks that arrive as one dotted name. It was passed.
2. The builder asked whether marks with another value than `true` should be left out too, because such a value would keep a later true mark from arriving. The answer was yes, and the second form does it for both ways of sending.
3. The second form was read against the first and against the script that sets the marks. It was passed without further wishes.
4. Three shapes are not tried by a case: a `true` at the place of an account, a `true` at the place of a part, and a single value in place of all marks. That they are left out was checked by reading.
5. This is a reading of the code. The test runs are listed apart.

Tier 1. Runtime file: src/core/SecretSync.ts. Test file: tests/integration/secret-sync-routes.test.ts.

- **Harm removed.** A saved sign-in can carry the mark that it belongs to the owner alone. The computers of one agent send each other their saved sign-ins. On 29 December 2026 a review tried the receiving part with invented values: a mark written as one long name with dots replaced the mark that was already there. Nobody was seen to be harmed by it.
- **Smallest change.** Before anything is stored, the receiver looks at the marks in the batch and leaves out those in an unknown form. Everything else in the batch is stored as before.
- **Left out on purpose.** The sending side, the store, the way ordinary entries are stored, the question to the owner and the marks already saved on a computer stay as they are. There is no new setting, route, file or timer.
- **Over-block and under-block.** Over-block: a mark in a form that only a future version might write would be left out and counted. No installed version writes one. Under-block: none known for marks that arrive this way.
- **Failure.** The marks are looked at before anything is written. A batch that cannot be opened is refused as before.
- **Does the server wait?** Nothing waits for it.
- **Layer and authority.** No new authority. A received batch can do less than before, and nothing that was refused is now allowed. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The rule works on the computer that receives. A computer with an older version keeps its old behavior until it is updated. Computers with different versions go on exchanging everything else.
- **External surfaces.** None. No page, no message, no route and no setting. One line in the server's own log, with a count and no names.
- **Rollback.** Revert the commit. Nothing was written in a new form, so there is nothing to clean up.
- LIVE: on with the installation.

### Seen before

- **Searched:** the exchange between computers, the store, the script that sets the marks, the helper that reads them, every place that hands a received batch on, earlier changes and open pull requests.
- **Found:** the rule "a receiver only ever adds marks" was there, but only for the usual nested form.
- **Reused:** the same way of adding, the same count in the log as for other left-out entries.
- **Not a repeat:** four planned cases fail without the change, each because the stored entries differ from what they should be.
- **Honest limit:** the cases do not try a `true` that stands too high, where only an account or a part is named, nor a single value in place of all marks. That these are left out was checked by reading the code.

### Constitution check

One completed run on 1 January 2027 at 01:05 Pacific, 113 standards, three possible points, all answered.

- **May code alone leave a mark out, and is the input kept (Structure Decides Alone Only on an Exact Match)?** That rule is about the meaning of words a person writes. Here the form of a data field is compared with the one known form, and its neighbor rule (The Body and the Mind) says that "structure may refuse malformed input". Nothing is lost by it: the computer that sent the batch still holds what it sent. The receiving log gets the number and the sender. The names are left out on purpose, because a mark names an account of the owner.
- **Can an entry become open to more people because its mark was left out (least revelation)?** An entry that is already marked on the receiving computer stays marked. That is the repair. If an entry came for the first time with a mark in an unknown form, it would be stored without a mark, the same as an entry sent without one. The current version holds the marks nested and sends them that way. A good mark that comes later is now added, which a false one in its place prevented before.
- **Who may see or use an entry when several people use one agent (An Instar Agent Always Serves a Team)?** The same as before. The change gives nobody access: no page, route or phone of a team member is touched, and entries are exchanged only between the agent's own computers. A marked entry still needs the owner's own message.

### Framework generality

The exchange runs in the agent's server. It is the same for claude-code, codex-cli, gemini-cli and pi-cli.

## Member: Two tests compare questions with checks

### Three questions

1. **Harm removed, and how often:** on 1 January 2027 a full test run needed a second try, because one case of `tests/e2e/presence-proxy.test.ts` counted three questions to the stand-in model and expected two. The case belongs to the notices a person gets while an answer takes long. The first notice asks no model. In these two cases the second one and every later check ask once each. The case assumed that exactly one later check has run when it looks. But when that check arrives a little before its planned time, the program plans the next one for the same time, so it is due at once. That is likely the cause, not proven: the run does not show when its checks ran.
2. **Smallest change:** two cases of one test file. They expect one question for the second notice and one for each later check that has run, instead of always two.
3. **Left out on purpose:** the program itself. There a check can also be followed at once by the next one, for example when it has nothing to send. Mostly the answer of a real model or the sending of a notice takes long enough that the planned time has passed. I have seen no effect on a person, and this change does not rule one out.

### What is known and what is inferred

- The two cases no longer fail when a later check runs more often than planned. They also do not show which check produced the last verdict.
- The comparison is a sum, as before: one check that asks twice and another one that does not ask at all would cancel each other out.

### What changes

- **Two cases** of the group for later checks compare the number of model questions with the number of checks: one for the second notice, plus the counter of later checks that the program itself keeps.
- **Everything else** the two cases compare is the same as before: the notices, the verdict and the words.

### 1. Over-block

None.

### 2. Under-block

A later check that runs too often is no longer noticed by these two cases. A check that asks the model twice, or a first notice that asks it, still makes them fail. The comparison holds for these two cases with their stand-in model; it is no general rule for the program.

### 3. Level-of-abstraction fit

In the test, because the wrong assumption stands there.

### 4. Signal vs authority compliance

No permission is touched.

### 4b. Judgment-point check

None. The change adds no limit. It replaces a fixed number by the number of checks that have run.

### 5. Interactions

None.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
unbounded-self-action: none. No restart, repeat, notice or message is added to the product.

### Simplest robust route
simplestRobustRoute: The change rests on the standard Zero-Failure: a red test is repaired, also when it is rare. Required outcome: the two cases do not fail only because a second later check ran before they looked. Failure prevented: a red run of a change that has nothing to do with it. Guard: a trial that makes the later check look 20 milliseconds early on purpose; the old form fails in it and the new form passes.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: test code.

### Team posture
Who may see: unchanged. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** the history of this test file and its earlier repairs
- **Nearest record:** the landed change that made three other cases of this file independent of a short stop of the computer
- **Found:** it counts the model questions at the moment of the first notice, and it did not look at the later checks
- **Differs:** here the later checks themselves are counted

### Constitution check

One run was completed on 1 January 2027, 05:07, with 113 standards checked. One remark:

- **Verify the State, Not Its Symbol:** the words are changed, the comparison is kept. It is a sum, so a doubled question and a missing one would cancel each other out. That was the same with the fixed number before. The papers now say so and no longer claim that each single check is shown to ask exactly once.

After the run only words in the papers were changed: for this remark, for the evidence, and in two sentences that now say that not every later check asks the model. The code did not change.

### Second-pass review

**Reviewer:** Reader: Codex Builder Two, a session that did not write this change. CODE PASS, 1 January 2027; the whole difference and the code of the notices were read, no tests were run by the reader. The reader found that in these two cases every later check raises the counter before the case can look. The reader also named the limits: the comparison is no general rule for the program, the two cases no longer notice too many checks, an early repeat is not impossible in the program, and the trial shows a possible cause and not the times of the original run.
