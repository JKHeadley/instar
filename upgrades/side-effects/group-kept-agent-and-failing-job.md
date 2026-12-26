# Side-Effects Review — Group: a restored agent is kept and a failing job reaches the one that can repair it

**Version / slug:** `group-kept-agent-and-failing-job`

**Change class:** correction — corrects: observed: on 25 December 2026 a made-up copy of an agent, cloned with the real ignore rules, had no settings, and the restore steps of the setup wizard could not go on; on 25 December 2026 a broken scheduled check went unnoticed by every agent, its notice was filed where no agent reads it, and the row stood on the list of the owner; on 22, 23, 24 and 25 December 2026 the lead reported test machines as flapping during ordinary updates — surface: the setup wizard, restore from GitHub, and "instar init --standalone" and the notice about a scheduled job that keeps failing and the alarm that a machine is flapping in and out of the verify line comes only when a machine really goes in and out

1. **Harm, one per member:** (1) The copy of an agent on GitHub never holds its settings. The restore text of the wizard changes that file all the same, and the restore by address stops at its first check. The text also shows the command that creates a new agent; that command looked only for the settings and would write a new, empty identity over the restored one. The missing settings were shown with a made-up clone on 25 December 2026, the overwriting was found in the code and is proven by a test case. No loss has been reported. (2) On 25 December 2026 a broken scheduled check went unnoticed by every agent. Its notice was filed where no agent reads it, and the list of the owner showed a line that only an agent could settle. (3) On four days in a row, 22 to 25 December 2026, the lead machine reported test machines as flapping during ordinary updates, so a real failure would have been one more line among false ones.
2. **Smallest change:** (1) Creating a new agent is refused when an identity is already there. The restore adds only the missing settings, with the command that keeps everything else. (2) Where the scheduler already writes its failure notice, it also sends one message to one agent session; the health line leaves the list of the owner only once that message arrived. (3) One counting function leaves out a catch-up of at most 15 minutes to a version the machine fell behind on only once, with no failed repair and no other cause.
3. **Left out:** (1) Creating a new agent in an empty place, the refusal when settings are there, "init --dir", what a backup holds, and the way a second machine is paired. (2) A new kind of notifier, a new job field, reminders, and any change to the notice for the person. An owner session on another machine is not reached; then the line stays on the list. (3) The alarm for a lead whose version changes in the middle of an episode, the number three and the 24 hours. Not yet observed on a running lead.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Creating a new agent is refused where an identity is; the restore adds only the settings | group-kept-agent-and-failing-job.md | upgrades/side-effects/kept-agent-and-failing-job.eli16.md |
| One message per outage goes to a named agent session; the line leaves the list of the person only once it arrived | group-kept-agent-and-failing-job.md | upgrades/side-effects/kept-agent-and-failing-job.eli16.md |
| A quick catch-up to a new version is not counted; everything else counts as before | group-kept-agent-and-failing-job.md | upgrades/side-effects/kept-agent-and-failing-job.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A first try by hand that stopped before its settings were written is refused when it is repeated; the message names the way on. The change removes a wrong report: ordinary updates were counted as a fault.
2. **Under-block:** A copy without AGENT.md is not recognised as an agent. The message can reach a session that then does nothing; the line stays under Health, and the notice for the person repeats after a day as before. A machine that needs up to 15 minutes for each of many updates is not reported here; the alarms for 30 minutes out of the line and for a repair that fails twice come as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The package brings the text of the wizard, so no migration is needed. The message is noted before it is sent, so a second failure or a restart during the send does not send it twice; if nobody is reached, it is tried again with the next notice. When the machine falls behind on the same version again, the first episode counts too from that moment on; an open episode counts once it is older than 15 minutes.
6. **External surfaces:** Three lines of the command "instar init --standalone", the answer of the installer to a taken name, and the restore steps of the wizard; The health answer has one more number for signed-in readers, only when it differs from the total, and the list of the owner shows the line less often; Fewer false notices about the test line; the list of episodes still shows every one.
7. **Multi-machine posture:** a restore and a job belong to the machine they run on; an owner session on another machine is not reached, and then the line stays on the list. Only the leading machine counts the episodes of the test line.
8. **Rollback cost:** revert the commit, or one member's files. No migration. A named session can stay in the setting; the old code does not read it.

## Framework generality

No difference: the restore, the message about a failing job and the count in the test line are the same for an agent on claude-code, codex-cli or gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added; the message goes out where the scheduler already writes its failure notice, once per outage.

## Tests

- The restored agent: without the repair 29 of 35 cases of the three test files pass and exactly six fail, as planned; with it, joined with main, all 393 cases of the 25 named files pass (356 unit, 33 integration, 4 end to end), none skipped.
- The failing job: the old code with the new tests fails exactly the 11 new cases; with the repair, joined with main, 16424 unit, 161 integration and 117 end-to-end cases of the 161 selected files pass; three unit cases were skipped, which need a speech program that machine lacks. The last step, the typing into a session, is a stand-in; a live look comes after the installation.
- The flapping count: the old code with the new tests fails exactly one case, six updates in a day; with the repair all 159 cases of the nine named files pass, none skipped.

## 6b. Operator-surface quality

Three lines of a refused command and one message to an agent session are new. No new button.

## 6c. Delight the user

A restored identity is not written over, and a fault goes to the one who can repair it.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop or timer. A message about a failing job that reached nobody is tried again only when the notice for the person is due again, and that ends with the first one that arrives.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Every change was checked on 25 December 2026, all four runs completed; every point is answered in the member's record: one for the restored agent, 112 standards, one possible point that is answered in its record, two for the failing job, 112 standards each, the first found one real weakness that is repaired, the seven notes of the second are answered in its record, one for the flapping count, 112 standards, two findings, both answered in its record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in. For the flapping count, whose own record leaves the verdict to the hand-in: Ladder Operations, not the author, PASS on the code by reading of 7c2e0a74, 25 December 2026.

## Member: A restored agent without settings is not written over

- **Harm:** the copy of an agent on GitHub never holds its settings, config.json. The restore text of the wizard changes that file all the same, and the restore by address stops at its first check. The text also shows the command that creates a new agent. That command looks only for the settings; without them it writes a new, empty identity over the restored one. The missing settings were shown with a made-up clone on 25 December 2026. The overwriting was found in the code and is proven by a test case. No loss has been reported.
- **Smallest change:** creating a new agent is refused when an identity is already there. The restore adds only the missing settings, with the command that keeps everything else.
- **Left out on purpose:** creating a new agent in an empty place, the refusal when settings are there, "init --dir", what a backup holds, and the way a second machine is paired.

### Summary of the change

initStandaloneAgent refuses when .instar/AGENT.md is there; the installer uses the same question; the restore text uses "init --dir". Tier 1, the lightest of the review levels: one refusal before anything is written, undone by a revert.

### Decision-point inventory

One: creating a new agent is refused when an identity is there without settings. The way on is named in the refusal.

### 1. Over-block

A first try by hand that stopped before its settings were written is refused when it is repeated. The message names the way on.

### 2. Under-block

A copy without AGENT.md is not recognised as an agent.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that creates a standalone agent, before its first write.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the question is asked before anything is written for one of them. The restore text is used by claude-code and Antigravity.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The package brings the wizard's text, so no migration is needed. Change 888 works on getDefaultJobs in the same file; this one only on initStandaloneAgent.

### 6. External surfaces

Three lines of the command "instar init --standalone", the installer's answer to a taken name, and the restore steps of the setup wizard. No route, request format or stored data changes.

### 7. Multi-machine posture

No state. The question looks at the folder on the machine where the command runs.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

What was restored stays, and only what is missing is added. A made-up agent with the real ignore rules, committed and cloned on 25 December 2026, without a network. In the clone: identity, memory notes, jobs, people. Not in it: config.json, the state folder, the secrets. The step that changes config.json ends with "no such file". No real restore was made. The commands themselves run in the tests, in a made-up home.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/init-keeps-restored-agent.test.ts, tests/unit/setup-wizard-completeness.test.ts, tests/integration/install-agent-init.test.ts. A made-up agent with the real ignore rules, committed and cloned on 25 December 2026, without a network. In the clone: identity, memory notes, jobs, people. Not in it: config.json, the state folder, the secrets. The step that changes config.json ends with "no such file". No real restore was made. The commands themselves run in the tests, in a made-up home.

### Seen before

- **Searched:** every caller of the command, the installer, the wizard's text, the ignore rules, the tests, open pull requests and waiting changes.
- **Found:** "init --dir" already adds only what is missing and makes a new key. The settings text of the wizard has no key.
- **Differs:** no new command. The waiting change 888 works on another part of the same file. The change to the greeting (1178) lies under this one.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the refusal a boundary that the code sets for itself (Rule 103)?** The boundary was there before: creating a new agent has always been refused where an agent already lives. It was recognised only by its settings file, and a restored agent does not have one. The purpose is the same as before, that nobody's identity and memory are written over. The refusal is not a dead end: it names the command that adds what is missing.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), code reading of c852afc7 on 25 December 2026. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. The question stands before the first write, and a folder with settings gets the same answer as before. The refusal advises nothing that removes anything.
2. "init --dir" is the right way: it makes a new key and takes a free port, and a case holds the seven restored files byte for byte.
3. The installer renames its own half-made folder and never removes it; a foreign file inside survives in the test.
4. The wizard stops when settings are still missing. That is right: a server without a key is the greater harm.
5. A first try by hand that stopped before its settings is refused as well. The words about a backup do not fit that case, but the way they name is the right one.
6. The planned red run was accepted: exactly six cases in three files.

Tier 1. Runtime file: src/commands/init.ts, src/commands/install.ts, .claude/skills/setup-wizard/SKILL.md. Test file: tests/unit/init-keeps-restored-agent.test.ts, tests/unit/setup-wizard-completeness.test.ts, tests/integration/install-agent-init.test.ts.

- **Harm removed.** The copy of an agent on GitHub never holds its settings, config.json. The restore text of the wizard changes that file all the same, and the restore by address stops at its first check. The text also shows the command that creates a new agent. That command looks only for the settings; without them it writes a new, empty identity over the restored one. The missing settings were shown with a made-up clone on 25 December 2026. The overwriting was found in the code and is proven by a test case. No loss has been reported.
- **Smallest change.** Creating a new agent is refused when an identity is already there. The restore adds only the missing settings, with the command that keeps everything else.
- **Left out on purpose.** Creating a new agent in an empty place, the refusal when settings are there, "init --dir", what a backup holds, and the way a second machine is paired.
- **Over-block and under-block.** Over-block: a first try that stopped between two writes, before its settings, is refused too when it is repeated by hand; the message names the way on, and the installer handles it by itself. Under-block: a copy without AGENT.md is not recognised as an agent.
- **Failure.** If the settings cannot be made, the restore stops and says so. The server is not started without a key.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** No state. The question looks at the folder on the machine where the command runs.
- **External surfaces.** Three lines of the command "instar init --standalone", the installer's answer to a taken name, and the restore steps of the setup wizard. No route, request format or stored data changes.
- **Rollback.** Revert the commit. Nothing is stored.

### Seen before

- **Searched:** every caller of the command, the installer, the wizard's text, the ignore rules, the tests, open pull requests and waiting changes.
- **Found:** "init --dir" already adds only what is missing and makes a new key. The settings text of the wizard has no key.
- **Differs:** no new command. The waiting change 888 works on another part of the same file. The change to the greeting (1178) lies under this one.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the refusal a boundary that the code sets for itself (Rule 103)?** The boundary was there before: creating a new agent has always been refused where an agent already lives. It was recognised only by its settings file, and a restored agent does not have one. The purpose is the same as before, that nobody's identity and memory are written over. The refusal is not a dead end: it names the command that adds what is missing.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the question is asked before anything is written for one of them. The restore text is used by claude-code and Antigravity.

## Member: A scheduled job that keeps failing reaches the agent that can repair it

### Three questions

1. **Harm removed, and how often:** on 25 December 2026 a broken scheduled check went unnoticed by every agent. Its notice was filed where no agent reads it, and the owner's list showed a line he could do nothing about.
2. **Smallest change:** where the scheduler already writes its failure notice, it also sends one message to one session. The health line is marked as "not the owner's" only once that message arrived.
3. **Left out on purpose:** a new kind of notifier, a new job field, reminders, and any change to the notice for the person.

### What changes

- `src/scheduler/JobScheduler.ts`: one message per outage to the owner session (tag `owner:SESSION`) or the fallback session; the outcome is stored beside the state the notice already has.
- `src/commands/server.ts`: hands the scheduler the agent message router and reads the setting `scheduler.failureOwnerSession` live.
- `src/server/routes.ts`, `src/monitoring/healthIssues.ts`: the health answer names the failures no agent was told about; only when these reach the old limit of 5 does the line ask something of the owner.
- `src/core/types.ts`: the setting. `src/data/awareness/job-failure-owner.md`: the text agents read about it.

### 1. Over-block

Nothing is refused.

### 2. Under-block

The message can reach a session that then does nothing. The line stays under Health, and the notice for the person repeats after a day as before. A message that was only queued for a session that is not running does not count as arrived.

### 3. Level-of-abstraction fit

The scheduler is the place that counts failures and knows when an outage begins and ends.

### 4. Signal vs authority compliance

This is a signal (docs/signal-vs-authority.md). It stops, retries and repairs nothing.

### 4b. Judgment-point check

Invariant: the limit of failures is the one the notice already had (3 in a row, 2 for a high or critical job). Which session is told is written by a person or an agent in the tag or the setting; nothing is guessed.

### 5. Interactions

- The notice for the person is sent, filed or kept locally as before.
- The message is noted before it is sent, so a second failure or a restart during the send does not send it twice. If the server stops in exactly that moment, or no session is reached, the message counts as not arrived, the line stays on the list, and it is tried again when the notice for the person is due again (after a day when that notice was filed quietly).
- If the job works again during the send, no trace of the outage stays behind.
- /health reads no file for this; the scheduler keeps the answer in memory and reads it back at its start.

### 6. External surfaces

`GET /health` has one more number for signed-in readers, only when it differs from the total. The Needs you list shows the line less often. No new route.

### 6b. Operator-surface quality

No page changes. One line that asks nothing of the owner leaves the list.

### 6c. Delight the user

The owner is no longer shown a fault he cannot repair.

### Self-action
unbounded-self-action: one message that arrives per outage of one job: to the owner session or, only if that failed, to the fallback. If neither arrived, the pair is tried again only on the existing widening rhythm of the notice for the person. The state is stored; no timer is added.

### Simplest robust route
simplestRobustRoute: this is it: one send where the notice is already made. Only marking the line would have hidden the fault from everyone.

### 7. Multi-machine posture
Machine-local by design: the machine that runs the job counts its failures and sends to a session on that same machine. If the owner session runs on another machine, it is not reached, and the line stays on the owner's list.
machine-local-justification: hardware-bound-resource

### Team posture
No new access. The message goes only to the agent's own sessions.

### 8. Rollback cost
Clear the setting and the tags, or revert the commit. Stored states with the extra field are read by the old code without trouble.

### Seen before

- **Searched:** the scheduler's failure notice, the health rows, the job anomaly notices, and the landed changes on them
- **Found:** #5217 keeps the notice on the owner's local list when there is no messaging service; #5090 keeps a held notice
- **Differs:** both are about the notice for the person. No agent session was ever told

### Constitution check

Two completed runs, 112 rules each. The first had 10 advisory notes and found one real weakness, which is repaired. The run on the final text has 7 notes, all on the points below.

- Close the Loop: in an earlier text a message that reached nobody was never tried again. Repaired: it is tried again with the next notice, and the line stays on the owner's list until then.
- User-Facing Fixes Ship Live, No Manual Work: which session repairs a job is a fact only the agent's own setup knows, so there is no default to guess. Nothing gets worse without it: the line stays on the owner's list as today.
- Judgment Within Floors: the limits (3 or 2 in a row, 5 for the line, a day for the next notice) stood there before and are not changed. Fewer than 5 failures never showed the line before either.
- Self-Heal Before Notify: the notice for the person is not changed here; this change brings the fault to the one who can repair it.
- Verify the State, Not Its Symbol: an arrived message is no proof of a repair. That is why the line stays under Health and the notice for the person repeats.
- Always a Multi-Machine Entity: see section 7; an owner on another machine is not reached, and then the line stays on the list.
- Live-User-Channel Proof: the tests use a stand-in for the last step, the typing into a session. The live look comes after the installation and is named under known limits.

### Second-pass review

**Reviewer:** Ladder Operations (non-author), PASS on the code, by reading of 421457f0, 25 December 2026.

- One send, where the notice is already made. It is saved before the send, so neither a second failure nor a restart sends it at once again.
- Only "delivered" or "read" counts. A recovery during the send leaves nothing behind.
- Nobody reached: the line stays, and the message is tried again with the next notice.
- Without tag and setting nothing changes.
- The 11 planned failures fit the 11 new cases.

## Member: Several updates in a day are no longer reported as a flapping test machine

Tier 1. Files: src/localVerify/lineSteward/lineState.ts, tests/unit/line-steward-lead.test.ts, upgrades/next/version-catch-up.md (release note).

- **Harm removed.** A false high alert for each test machine on every day with more than three updates that change the test program. An update that leaves it alone never opened an episode. A real failure would drown in them.
- **Smallest change.** One counting function leaves out a quick catch-up to a lead version that occurs only once in the window. No new setting, no new stored field.
- **Left out on purpose.** The alarm for a lead whose version changes in the middle of an episode. The number three and the 24 hours.

### Review

- **Over-block.** Removed: normal updates were reported as a fault.
- **Under-block.** A machine that needs up to 15 minutes for each of many updates is not reported here. If it stays out for 30 minutes or a repair fails twice, the other two alarms come as before. A machine that falls back to an old version and is repaired again and again meets the same lead version more than once, so all those episodes count.
- **When a second episode with the same version comes.** Then the first one counts too, from that moment on. The existing tests, which use one lead version for every episode, pass unchanged for this reason.
- **An episode that is still open.** It is left out while it is younger than 15 minutes and counts after that, looked at on every pass.
- **Layer and authority.** See docs/signal-vs-authority.md. The count only decides about a notice and its own 24-hour acknowledgement. Repairs run either way.
- **Interactions.** The acknowledgement that the notice set also silenced reminders for a machine that was out for another reason. Without the false notice those reminders come again, which is right.
- **External surfaces.** Fewer messages. The read of the episodes is unchanged and still lists every one.
- **Multi-machine posture.** Only the lead counts; the record moves with the lead as before.
- **Migration.** None. Old rows hold everything the count needs.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the history of the steward and its tests.
- **Found:** an earlier change made this notice tell afterwards instead of stopping repairs, and once a day.
- **Differs:** that changed what the notice does; this changes what counts as flapping.

### Constitution check

One run on the full text, 112 standards, two findings.

- **Judgment Within Floors.** The 15 minutes are a chosen limit, about three times the longest catch-up seen. An update that takes longer counts as before, so a wrong limit brings back a notice, never hides a machine that stays out: that one has its own alarm after 30 minutes.
- **Verify the State, Not Its Symbol.** The finding doubted that the slow episodes in the test last 20 minutes. They do: the helper moves the clock one minute per pass. The test now checks the recorded length itself.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
