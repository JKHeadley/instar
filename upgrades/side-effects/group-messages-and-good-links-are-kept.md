# Side-Effects Review — Group: messages around a move and good links are kept

**Version / slug:** `group-messages-and-good-links-are-kept`

**Change class:** correction — corrects: observed: on 25 December 2026, in two test moves of a Codex conversation, six test messages sent within seconds of the move were never typed; a report of 24 December 2026 that the shipped instruction for a regular check tells an agent to remove links between conversations and projects whose folder is missing on the machine it runs on; the public pages listed four parts as "written, not connected yet" that no program file ever loaded — surface: a message written while a conversation moves to another machine and the instruction of the check for links between conversations and projects and the public pages about what the program does

1. **Harm, one per member:** (1) Two test moves of a Codex conversation on 25 December 2026 lost six messages. Five reached the new machine while its session was still starting: the sender was told "accepted", then the message was refused and nobody typed it later. One was waiting on the old machine when a move was tried a second time within seconds: the new machine refused the waiting messages, the conversation moved all the same, and the message stayed behind. Both can only happen where the delivery reader for Codex is switched on, which no machine in daily use has. (2) A regular check asks the agent whether the project folder of every conversation exists, and to remove links that are broken. With several machines a folder may exist only on the one that runs the conversation, so the instruction could make the agent remove a good link. Reported on 24 December 2026; a loss has not been seen. (3) No failure is claimed. Four parts were written between March and May 2026 and never started; no program file loads them. Every full run still compiles and tests them: 2,004 lines of program and 1,785 lines of tests that load nothing else. The public pages listed all four as "written, not connected yet".
2. **Smallest change:** (1) A message for a session that is just starting waits in the list that exists for a busy session. The move answers "try again" when the other machine refused the waiting messages. A hand-over with nothing waiting is not sent, and a machine types a waiting message only while the record names it as the owner. (2) Two lines of the instruction now say: report it, ask the machine that owns the conversation, and never remove a link only because the folder is missing here. (3) The four files and the three test files that load nothing else are deleted, and the lists and pages that name them are corrected.
3. **Left out:** (1) The copy that a called-off move leaves on the other machine: until it is removed, a further move is answered "try again" while the same message still waits, and nothing is lost by that. A message waiting in a busy conversation that is moved by hand is a separate change. (2) All other steps of the check, and a line the owner has changed. (3) The proposals page and the phone screen that reads it, because they are in use; the Slack route that refuses on purpose; the rules that write files for each engine; comments in other source files.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A starting Codex session lets a message wait, and a refused hand-over answers "try again" | group-messages-and-good-links-are-kept.md | upgrades/side-effects/messages-and-good-links-are-kept.eli16.md |
| The regular check reports a missing project folder and asks the machine that owns the conversation | group-messages-and-good-links-are-kept.md | upgrades/side-effects/messages-and-good-links-are-kept.eli16.md |
| No program file loads them; the public pages describe what runs | group-messages-and-good-links-are-kept.md | upgrades/side-effects/messages-and-good-links-are-kept.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** two correct one thing that was seen or reported, the third removes what nothing starts, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A move with a message still waiting is refused with "try again" where it went through before without that message; it ends by itself, because the session goes on answering where it is.
2. **Under-block:** If a starting session never gets its first message typed, the messages behind it wait too; the check for sessions that never started is set for that case. The instruction is a request to a model, not a lock. Files that drift apart between engines are watched by nobody, before and after this change.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The waiting message is typed after the first one and after older waiting ones, in their order. The new entry stands beside the existing ones in the step that carries changed sentences to installed instructions. The rules that write files for each engine and the runbooks for repairs go on as before.
6. **External surfaces:** The route for a move can answer 409 with "failedNeedsRetry" in one more case, in the shape callers already handle; Nothing new is shown for the check; The public pages say what the program does.
7. **Multi-machine posture:** each machine decides for itself, and the parts work with a machine that does not have this change yet; a machine no longer judges about folders of another one.
8. **Rollback cost:** revert the commit, or one member's files. Installed copies of the changed instruction keep the new sentences, which stay right.

## Framework generality

The wait for a starting session concerns codex-cli, where a message is confirmed by its transcript; claude-code and gemini-cli sessions take a message as before. The other changes do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Messages around a move: without the repair exactly the four planned of 47 cases fail; with it, joined with main, all 593 cases of the 28 named files pass (439 unit, 143 integration, 11 end to end). They use stand-ins for the terminal and for the other machine. A move between two real machines with the reader on is still owed.
- The instruction of the check: without the repair 13 of 15 cases of the test file pass and exactly the two planned ones fail; with it, joined with main, all 276 cases of the 20 named files pass (255 unit, 21 integration), none skipped.
- The removed parts: there is no failing test before, because nothing is repaired. Joined with main, 17919 unit, 233 integration and 54 end-to-end cases of 189 files pass; three speech cases were skipped, which need programs that machine lacks. After that run one sentence of a public page was corrected.

## 6b. Operator-surface quality

One more reason in an answer that already exists. No new button.

## 6c. Delight the user

A message written during a move arrives, and a good link stays.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The existing check for sessions that never started is used once more.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all three runs completed; every point is answered in the member's record: one for the messages around a move, two possible points that are answered in its record, one for the instruction of the check, 112 standards, one possible point that is answered in its record, one for the removed parts, 112 standards, three points that are answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A message sent around a move is not lost

- **Harm:** two test moves of a Codex conversation on 2026-12-25 lost six messages. Five reached the new machine while its session was still starting: the sender was told "accepted", then the message was refused and nobody typed it later. One was waiting on the old machine when a move was tried a second time within seconds: the new machine refused the waiting messages, the conversation moved all the same, and the message stayed behind. Both can only happen where the Codex delivery reader is switched on, which today is no machine in daily use. With the reader off, 12 of 12 messages sent right after a move were typed.
- **Smallest change:** four short pieces. The session manager lets a message for a session that is just starting wait in the list that already exists for a busy session. The move route answers "try again" when the other machine refused the waiting messages, exactly as it already does when the old session could not be closed. A hand-over with nothing waiting is not sent at all, so a machine that keeps no such list can still take the conversation. And a machine types a waiting message only while the record names it as the owner. No setting removes either loss.
- **Left out on purpose:** This change stands on "a moved conversation goes on at once" and is landed behind it. Left out: the copy that a called-off move leaves on the other machine. Until it is removed, a further move is answered "try again" while the same message is still waiting; nothing is lost by that. The repair is in the store and goes with the next change to the store. A message waiting in a busy conversation that is moved by hand is a separate small change.

### Summary of the change

A message that reached a Codex session while it was still starting was refused after it had been accepted. It now waits and is typed after the first one. A move whose waiting messages the other machine refused no longer goes through without them: it answers "try again". Tier 1, four runtime files.

### Decision-point inventory

`message for a session that is just starting` — invariant; basis: enumerable-domain; evidence: a first message is recorded as still to be typed, or was typed here and has no Codex record yet; in every other case the old refusal stays. `move after the other machine refused the waiting messages` — invariant; basis: irreversible-consequence; evidence: a waiting message left on a machine that no longer owns the conversation is never typed. `who may type a waiting message` — invariant; basis: enumerable-domain; evidence: the ownership record names exactly one machine.

### What happens in both cases

Before: a message that came while the new session was starting was refused after it had been accepted, and a move went through although the waiting messages had stayed behind. After: the message waits and is typed once after the first one, and the move answers "try again" and changes nothing.

### 1. Over-block

A move with a message still waiting is now refused with "try again" where it went through before without that message. It ends by itself, because the session goes on answering where it is. The conversation stays whole on its machine. Known limit: if this machine does not know the other machine's key, every move is refused, also with nothing waiting, and the answer names the reason. That check stands in a file under the delivery certificate and was left alone.

### 2. Under-block

If a starting session never gets its first message typed, the messages behind it wait too. The check for sessions that never started is set for that case, as for the first message itself. A message left over from an earlier session of the same name does not make a session count as starting: only messages created since this session started do. An older test, tests/unit/codex-ledger-honesty-cmt2795.test.ts, found this during the work and guards it unchanged.

### 3. Level-of-abstraction fit

Both places already make this decision for a neighbouring case: the session manager for a busy session, the route for a session that could not be closed.

### 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is moved, and no model call is added.

### 5. Interactions

The waiting message is typed after the first one and after older waiting ones, in their order. A session with neither a first message to type nor one typed still refuses, so the sender keeps the message. A caller that needs the text typed at once is refused as before.

### 6. External surfaces

`POST /pool/transfer` can answer 409 with `failedNeedsRetry` in one more case. The shape of the answer is the one callers already handle.

### 6b. Operator-surface quality

No operator surface.

### 6c. Delight the user

- Screenshots: no visible change — no screen changes; one more reason in an answer that already exists

### 7. Multi-machine posture

This is about moves between machines. Each machine decides for itself, and both parts work with a machine that does not have this change yet.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, two possible violations.

- **No Deferrals.** Both left-out parts have an owner and are under way. Removing the stale copy belongs in the message store; that repair is written with its tests and goes into the change of the store that follows this one. The message waiting in a busy conversation that is moved by hand was handed to the owner of the moves as a change of its own. Neither loses a message through this change.
- **Bug-Fix Evidence Bar.** The finding is right about the run with the reader off: it shows only that daily use is not affected. The evidence for the repair is the tests: on the code before this change the two new cases fail as the two real losses did, and with it they pass. The proof on two real machines is still owed. It is the next test move with the reader on, and it comes before the delivery trial that switches the reader on anywhere. No change was made for this finding.

### Conclusion

No message sent around a move is lost in the tests. The proof on real machines is two complete moves in the test setup before the Codex delivery trial.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

### Evidence pointers

tests/unit/moved-message-not-blocking.test.ts.

### Seen before

- **Searched:** the history of the session manager and the move route, and the open pull requests.
- **Found:** the wait for a busy session, the "try again" answer for a session that could not be closed, and the change that lets a moved conversation go on at once.
- **Differs:** those did not cover a session that is just starting, nor waiting messages the other machine refused. This change stands on the last one named.

### Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading, no run of its own (2026-12-25). The first version was sent back: it would have refused every move to a machine that keeps no list of messages, even with nothing waiting. That is repaired: a hand-over with nothing waiting is not sent, and a waiting message still goes the old way. A row is made and checked with the same owner number, so nothing that is typed today is lost by it. The repaired check for a starting session counts a row only if it was created since this session started; an unreadable start time means refuse, as today. It is the rule the session manager already uses for older unanswered rows. Known limit, accepted: when the other machine's key is not known here, a move is refused also with nothing waiting. Asked for before the seal and met: exactly the 4 planned failures on the code before, and a green run joined with main that includes tests/unit/codex-ledger-honesty-cmt2795.test.ts.

Tier 1. Four runtime files: src/commands/server.ts, src/core/SessionDrainRunner.ts, src/core/SessionManager.ts, src/server/routes.ts. Two test files: tests/unit/moved-message-not-blocking.test.ts, tests/integration/pool-placement-transfer-routes.test.ts.

- **Harm removed.** Two test moves of a Codex conversation on 2026-12-25 lost six messages. Five reached the new machine while its session was still starting: the sender was told "accepted", then the message was refused and nobody typed it later. One was waiting on the old machine when a move was tried a second time within seconds: the new machine refused the waiting messages, the conversation moved all the same, and the message stayed behind. Both can only happen where the Codex delivery reader is switched on, which today is no machine in daily use. With the reader off, 12 of 12 messages sent right after a move were typed.
- **Smallest change.** Four short pieces. The session manager lets a message for a session that is just starting wait in the list that already exists for a busy session. The move route answers "try again" when the other machine refused the waiting messages, exactly as it already does when the old session could not be closed. A hand-over with nothing waiting is not sent at all, so a machine that keeps no such list can still take the conversation. And a machine types a waiting message only while the record names it as the owner. No setting removes either loss.
- **Left out on purpose.** This change stands on "a moved conversation goes on at once" and is landed behind it. Left out: the copy that a called-off move leaves on the other machine. Until it is removed, a further move is answered "try again" while the same message is still waiting; nothing is lost by that. The repair is in the store and goes with the next change to the store. A message waiting in a busy conversation that is moved by hand is a separate small change.
- **In both cases.** Before: a message that came while the new session was starting was refused after it had been accepted, and a move went through although the waiting messages had stayed behind. After: the message waits and is typed once after the first one, and the move answers "try again" and changes nothing.
- **Over-block.** A move with a message still waiting is now refused with "try again" where it went through before without that message. It ends by itself, because the session goes on answering where it is. The conversation stays whole on its machine. Known limit: if this machine does not know the other machine's key, every move is refused, also with nothing waiting, and the answer names the reason. That check stands in a file under the delivery certificate and was left alone.
- **Under-block.** If a starting session never gets its first message typed, the messages behind it wait too. The check for sessions that never started is set for that case, as for the first message itself. A message left over from an earlier session of the same name does not make a session count as starting: only messages created since this session started do. An older test, tests/unit/codex-ledger-honesty-cmt2795.test.ts, found this during the work and guards it unchanged.
- **Layer and authority.** Both places already make this decision for a neighbouring case: the session manager for a busy session, the route for a session that could not be closed. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** The waiting message is typed after the first one and after older waiting ones, in their order. A session with neither a first message to type nor one typed still refuses, so the sender keeps the message. A caller that needs the text typed at once is refused as before.
- **Multi-machine posture.** This is about moves between machines. Each machine decides for itself, and both parts work with a machine that does not have this change yet.
- **External surfaces.** `POST /pool/transfer` can answer 409 with `failedNeedsRetry` in one more case. The shape of the answer is the one callers already handle.
- **Rollback.** Revert the commit. No migration or state repair.

### Constitution check

One run on these records, completed, two possible violations.

- **No Deferrals.** Both left-out parts have an owner and are under way. Removing the stale copy belongs in the message store; that repair is written with its tests and goes into the change of the store that follows this one. The message waiting in a busy conversation that is moved by hand was handed to the owner of the moves as a change of its own. Neither loses a message through this change.
- **Bug-Fix Evidence Bar.** The finding is right about the run with the reader off: it shows only that daily use is not affected. The evidence for the repair is the tests: on the code before this change the two new cases fail as the two real losses did, and with it they pass. The proof on two real machines is still owed. It is the next test move with the reader on, and it comes before the delivery trial that switches the reader on anywhere. No change was made for this finding.

### Seen before

- **Searched:** the history of the session manager and the move route, and the open pull requests.
- **Found:** the wait for a busy session, the "try again" answer for a session that could not be closed, and the change that lets a moved conversation go on at once.
- **Differs:** those did not cover a session that is just starting, nor waiting messages the other machine refused. This change stands on the last one named.

## Member: A folder missing here is no reason to remove a link

- **Harm:** last seen on 24 December 2026 (71774608). A regular check asks the agent to look whether the project folder of every conversation exists, and to remove links that are broken. With several machines a folder may exist only on the one that runs the conversation. The instruction could make the agent remove a good link. A loss has not been seen.
- **Smallest change:** two lines of the instruction now say: report it, ask the machine that owns the conversation, and never remove a link only because the folder is missing here.
- **Left out on purpose:** all other steps of the check, and a line you have changed yourself.

### Summary of the change

Two sentences of the shipped coherence-audit instruction change; the existing sentence migration carries them to installed copies with their stamps. Tier 1, two runtime files.

### Decision-point inventory

None added.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

The instruction is a request to a model, not a lock.

### 3. Level-of-abstraction fit

Simplest sound route: the wrong advice stands in the instruction, so it is corrected there.

### Framework generality

The instruction is the same for claude-code, codex-cli and gemini-cli; each installed copy is updated.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The change for the learning example (S1214) adds an entry to the same step and landed first. This one stands on it and keeps both entries.

### 6. External surfaces

Nothing new is shown.

### 7. Multi-machine posture

This is the very point: a machine no longer judges about folders of another one.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A machine removes no link because of a folder it cannot see. One report of 24 December 2026. No loss is counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop.

### Evidence pointers

tests/unit/approval-where-required-skill-text.test.ts. One report of 24 December 2026. No loss is counted.

### Seen before

- **Searched:** the shipped instruction, the step that updates installed instructions, and open changes in both files.
- **Found:** that step already replaces single shipped sentences and leaves changed ones alone. This change adds one entry to it.
- **Differs:** no new step.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven, and does the test fit?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The named test file is the one for the step that carries changed sentences to installed instructions. Its new cases install and update exactly this instruction, and both fail without the change. That a good link was ever lost is not claimed.

### Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the code. The builder proposed the solution.

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. Both old lines are matched as whole lines, so a line that somebody has extended stays as it is.
2. The stamp of an installed copy is renewed only if it named the old text. A copy changed by its owner still counts as changed.
3. The step for the other instructions behaves as before.
4. No loss is claimed. The record says that the harm was possible, not counted.
5. On 25 December 2026 the change was put on top of S1214, which adds an entry to the same step. Both entries stay. The own rule for the renewed stamp fell away, because S1214 brings the same rule for every such entry. Both runs, with and without the change, were made on this joined version.

Tier 1. Runtime file: src/commands/init.ts and src/core/PostUpdateMigrator.ts. Test file: tests/unit/approval-where-required-skill-text.test.ts.

- **Harm removed.** Last seen on 24 December 2026 (71774608). A regular check asks the agent to look whether the project folder of every conversation exists, and to remove links that are broken. With several machines a folder may exist only on the one that runs the conversation. The instruction could make the agent remove a good link. A loss has not been seen.
- **Smallest change.** Two lines of the instruction now say: report it, ask the machine that owns the conversation, and never remove a link only because the folder is missing here.
- **Left out on purpose.** All other steps of the check, and a line you have changed yourself.
- **Over-block and under-block.** A link that is really broken stays until the other machine has been asked.
- **Failure.** If an installed copy cannot be read, it is left as it is and the update names it.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is the very point: a machine no longer judges about folders of another one.
- **External surfaces.** Nothing new is shown.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the shipped instruction, the step that updates installed instructions, and open changes in both files.
- **Found:** that step already replaces single shipped sentences and leaves changed ones alone. This change adds one entry to it.
- **Differs:** no new step.

### Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the repair proven, and does the test fit?** The reviewer of the code ran no tests, but the tests ran separately; both results stand in this record. The named test file is the one for the step that carries changed sentences to installed instructions. Its new cases install and update exactly this instruction, and both fail without the change. That a good link was ever lost is not claimed.

### Framework generality

The instruction is the same for claude-code, codex-cli and gemini-cli; each installed copy is updated.

## Member: Four parts that nothing starts are removed

### Three questions

1. **Harm removed, and how often:** no failure is claimed. Four parts were written between March and May 2026 and never started; no program file loads them. Every full run still compiles and tests them: 2,004 lines of program and 1,785 lines of tests that load nothing else. The public pages listed all four as "written, not connected yet".
2. **Smallest change:** delete the four files and the three test files that load nothing else, and correct the lists and pages that name them.
3. **Left out on purpose:** the proposals page and the phone screen that reads it, because they are in use; the Slack route that refuses on purpose; the rules that write files for each engine; comments in other source files; and a watch for files that drift apart between engines, which nobody delivers and which goes to the Chief of Staff as an open order.

### What is known and what is inferred

- Known: the outcomes these parts were meant for, and what delivers them today. Engines in step: skills are written for each engine at an update and by the learned-skill reconciler; hook and memory files are written once for each set of engines; nobody watches for later drift. A proposal for a failure that no runbook knows: nobody writes one, before or after this change. One leader among machines for repairs: the ordinary lease. Slack messages written while the server is down: delivered in part. After a start the Slack adapter looks in the channels where a session was running, handles the newest message and keeps up to twenty as context (`_recoverOnStartup` in `SlackAdapter.ts`, read in the code; `tests/unit/slack-thread-session-routing.test.ts` runs its question to Slack, not the answer). A lifeline would have kept every message; none ever ran.
- Known: the Proposals screen of the phone app stays empty, as today, because nothing has ever written a proposal in a running agent.
- Known: `src/remediation/audit/AuditProjection.ts` had one reader, a removed part, and has none afterwards. It is not taken along here.
- Known: design texts stay as a record of their time and still name the parts. Some comments in other source files do too.

### What changes

- `src/monitoring/FrameworkParitySentinel.ts`, `src/remediation/NovelFailureReviewer.ts`, `src/remediation/PrimaryAggregatorLease.ts`, `src/lifeline/SlackLifeline.ts`: removed. The first three had a test file each that loads nothing else; those go too.
- `src/monitoring/guardManifest.ts`: the line for the removed sentinel goes.
- `docs/standards-backreference-infrastructure-baseline.json`, `scripts/lint-standard-code-backreference.mjs`: the list of old files is one shorter, with its count and checksum.
- `tests/e2e/parity-primitives-lifecycle.test.ts`: the two cases that load only the sentinel go; the others stay.
- `tests/unit/sec164-inbound-mask.test.ts`: one line that read the removed Slack file goes; the case stays.
- `README.md`, `docs/messaging-platform-parity.md` and four pages under `site/src/content/docs`: describe what runs.

### 1. Over-block

None: nothing is refused.

### 2. Under-block

None: nothing is let through that was held before, because none of them ever ran.

### 3. Level-of-abstraction fit

At the source: the unused files themselves.

### 4. Signal vs authority compliance

No permission is touched. None of them ever decided anything in a running agent.

### 4b. Judgment-point check

No judgment is added or removed: the one that would have asked a model was never started.

### 5. Interactions

The rules that write files for each engine go on running at an update. The remediator goes on with its runbooks. The proposals route goes on answering, with an empty list where no proposal is stored. Slack goes on as before.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

The pages say what the program does, so nobody looks for a part that never ran.

### Self-action
none.

### Simplest robust route
simplestRobustRoute: Required outcome: no unused part is compiled, tested or described as if it ran. Connecting them was the wider way and is out: other parts do one of the jobs in full and two in part, and the rest would be new work with a decision of its own. A watch over files that drift apart goes to the Chief of Staff, who asked for every outcome that nobody delivers. Failure prevented: a reader or a later change that builds on a part that never ran. Guard: the type check, and the cases that cover living parts stay.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored and nothing differs by machine: every machine runs the same program without the four files.

### Team posture
Who may see: nobody sees anything different. Who may act: unchanged.

### 8. Rollback cost
Revert the commit. Nothing is stored.

### Seen before

- **Searched:** open work of the project that simplifies the program, every file that names the parts, and their designs
- **Found:** the owners of the parts agree in writing; the phone screen that reads stored proposals, which therefore stays
- **Differs:** nothing else removes them.

### Constitution check

25 December 2026, 18:27 PT: one run, completed, 112 standards, three points. (1) Cross-Store Coherence: hook and memory files are not watched for drift. True, and the same before this change; it goes to the Chief of Staff. (2) Claims Carry Their Evidence: the public page said that Slack fetches messages after a restart. The code was read again: only the newest message in channels where a session was running is answered. The page and this text say that since. (3) Attributed Statements: this text said that the owner still wants engines in step, without a source. That sentence is gone. The text was corrected after the run, not checked again.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), verdict PASS on the code, by reading. 2026-12-25.
