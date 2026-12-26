# Side-Effects Review — Group: a guide shows a complete lesson, and four small things work as they should

**Version / slug:** `group-a-guide-shows-a-complete-lesson`

**Change class:** correction — corrects: observed: the example in the memory guide left out two required parts of a lesson, and following it led to a refusal, reported on 15 December 2026; after the old projects of a conversation were archived and a new one was registered, the overview still called the conversation ambiguous and showed the name of an archived project, reported on 13 December 2026; the watchdog stopped a helper that was supposed to wait quietly for work, and its tools disappeared from the conversation, reported on 16 December 2026; a person who is not on the allowed list got a private refusal after every ordinary message in a channel, although nobody had addressed the agent, reported on 18 and 19 June 2026; shown on 25 December 2026 with a made-up folder: the rules for a Git backup were only written when no ignore file was there — surface: the instructions an agent reads for tidying its memory and the overview of the projects of an agent and the desktop tools of a conversation and what people in a Slack channel see of the agent and the Git backup of the agent folder

1. **Harm, one per member:** (1) The example in the memory guide left out two required parts of a lesson. Following it led to a refusal. Reported on 15 December 2026. (2) On 13 December 2026 a conversation had two archived projects and one new one. The overview still called it ambiguous and showed the name of an archived project. Nobody could repair that by hand. (3) The watchdog stopped a helper that was supposed to wait quietly for work. Its tools disappeared from the conversation. Reported on 16 December 2026. (4) In a Slack channel where the agent only listens, a person who is not on its allowed list got a private refusal after every ordinary message to other people. Reported on 18 and 19 June 2026, and the same place was unchanged on 25 December. (5) The Git backup has rules for files that stay on the machine. They were written only when the folder had no ignore file yet. Shown on 25 December 2026 with a made-up folder.
2. **Smallest change:** (1) The example has a title and a description, and an update replaces the exact old example in existing guides. (2) Archived projects are left out when the overview counts, names and lists the projects of a conversation, as long as another project is there. (3) The watchdog recognizes the direct launcher and the two steps that start the named desktop tool. (4) The notice is sent only when the person addressed the agent: a direct message, a mention, or the conversations command. (5) An ignore file that is there gets the missing rules, and before every commit and every upload Git itself is asked for the names. If one of these files is among them, the commit or the upload stops.
3. **Left out:** (1) the service still checks every lesson; personal instructions and existing memories stay as they are. (2) every record of a project, the rule that two projects which are not archived are a question, and the matching of progress to a project. (3) the watchdog still checks other commands, including work the helper starts. (4) who is allowed, the permission check behind it, the commands, and the refusal itself. (5) every existing copy, every key, the ignore rules of the owner, which files belong in a backup, and the times at which one is made.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The example in the memory guide has the title and description the service asks for | group-a-guide-shows-a-complete-lesson.md | upgrades/side-effects/a-guide-shows-a-complete-lesson.eli16.md |
| Archiving an old project settles which project a conversation is about | group-a-guide-shows-a-complete-lesson.md | upgrades/side-effects/a-guide-shows-a-complete-lesson.eli16.md |
| The watchdog knows the desktop helper and leaves it running between requests | group-a-guide-shows-a-complete-lesson.md | upgrades/side-effects/a-guide-shows-a-complete-lesson.eli16.md |
| A person who does not address the agent gets no private refusal | group-a-guide-shows-a-complete-lesson.md | upgrades/side-effects/a-guide-shows-a-complete-lesson.eli16.md |
| A Git backup stops before it uploads files that must stay on the machine | group-a-guide-shows-a-complete-lesson.md | upgrades/side-effects/a-guide-shows-a-complete-lesson.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** No new restriction applies to recording a lesson. A different spelling or version of the desktop helper can still be interrupted. A copy whose history already holds such a file is not sent any more.
2. **Under-block:** The service still checks the actual lesson. A finished or abandoned project beside an active one still counts as a question; archiving it is the way out. A stalled desktop helper of the recognized kind can be left alone. Every refused Slack message ends at the same place as before. Names are compared, not contents.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The existing update step keeps matching copies of a guide in step and leaves edited ones alone. The overview is the only reader of these rows. The rules of the watchdog for the document helpers stay in place, and work below the desktop helper is still reviewed. The later permission check of Slack already stays silent for messages that address nobody; both now agree. The recommended backup asks the same check before it sends.
6. **External surfaces:** the example in the instructions for tidying memory; the rows of the overview that say which project a conversation belongs to; no new field and no stored data; the waiting desktop tool stays available; there is no new notice; one private Slack notice is sent less often; the Git backup of the agent folder; no route, request format, limit or screen changes.
7. **Multi-machine posture:** each machine updates its own guides, reads its own process list and checks its own copy before it sends it; nothing new is stored.
8. **Rollback cost:** revert the commit, or one member's files. An update replaces the exact old example in unchanged guides. After a revert a corrected guide keeps its example, which stays valid, and added ignore rules stay in the file and do no harm.

## Framework generality

The guide is updated in the shared copy and in the copies for claude-code and codex-cli. The desktop helper is recognized only as a direct child of claude-code; codex-cli and gemini-cli keep their current checks. The overview, the Slack notice and the Git backup are the same for every program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The memory guide: without the repair exactly the two planned of 13 cases fail; with it all 409 cases of the 28 named files pass (327 unit, 40 integration, 42 end to end), none skipped.
- The archived project: without the repair exactly the three planned of five cases fail; with it all 18 cases of the 3 named files pass (11 unit, 7 integration), none skipped.
- The desktop helper: without the repair exactly the one planned of seven cases fails; with it all 1,101 cases of the 40 named files pass (1,026 unit, 54 integration, 21 end to end), none skipped.
- The Slack notice: without the repair exactly the one planned of six cases fails; with it all 728 cases of the 60 named files pass (581 unit, 136 integration, 11 end to end), none skipped.
- The Git backup: without the repair exactly the eleven planned of 12 cases fail; with it all 395 cases of the 27 named files pass (375 unit, 15 integration, 5 end to end), none skipped.

## 6b. Operator-surface quality

No new button or page. One new text: a Git backup that stops says why.

## 6c. Delight the user

Four answers or warnings that were wrong or incomplete are right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, all five runs completed; every point is answered in the member's record: one for the memory guide, with three possible points that are answered in its record, one for the archived project, with one possible point that is answered in its record, one for the desktop helper, with three possible points that are answered in its record, one for the Slack notice, with one possible point that is answered in its record, one for the Git backup, with two possible points that are answered in its text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The memory guide shows a complete lesson

- **Harm:** The example in the memory guide left out two required parts of a lesson. Following it led to a refusal. Reported on 15 December 2026.
- **Smallest change:** Give the example a title and a description, and replace the exact old example in existing guides.
- **Left out on purpose:** The service still checks every lesson. The update leaves personal instructions and existing memories alone.

### Summary of the change

installBuiltinSkills supplies title and description. The existing stamped skill migration replaces only the prior request body in the canonical, Claude and Codex copies. Tier 1.

### Decision-point inventory

An exact text match determines whether the updater makes a replacement.

### 1. Over-block

No new restriction applies to recording a lesson.

### 2. Under-block

The service still validates the actual submission.

### 3. Level-of-abstraction fit

Simplest sound route: correct the example where it is wrong and let the existing step for such guides carry it to installed agents. Accepting the old form in the service would have weakened a check to excuse a wrong example.

### Framework generality

The update checks the shared guide and its copies for Claude Code and Codex.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing update mechanism keeps matching copies in step and protects unrelated edits.

### 6. External surfaces

The agent sees an example in the instructions for tidying memory.

### 7. Multi-machine posture

The updater checks the guides in the local agent home. It does not submit a lesson.

### 8. Rollback cost

Revert the commit. A guide that was already corrected keeps its example, which stays valid for the service. No state repair.

### Conclusion

An agent following the supplied example now has both required pieces of text. The report of 15 December 2026 described a rejected attempt to record a lesson by following the supplied example.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/unit/approval-where-required-skill-text.test.ts. The report of 15 December 2026 described a rejected attempt to record a lesson by following the supplied example.

### Seen before

- **Searched:** I compared the example with the receiving service, the evidence rules, the three installed copies and pending changes.
- **Found:** The service requires a title and description. The old example supplied an insight instead. The service can derive a supporting note from the required text.
- **Differs:** Installing a missing guide would leave old copies untouched, so the updater also replaces the exact example.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is it shown that the corrected example is accepted?** The case reads the example from a fresh guide and puts it through the same function with which the service prepares the evidence, and it checks both required texts. It does not send a lesson, because that would write one into a memory. The old example fails there.
- **Is a revert really enough to undo it?** For the code, yes. A guide that was already corrected keeps the corrected example after a revert, which stays valid, because the service asks for the same two texts. The section about undoing now says that.
- **Is this the simplest robust way?** Yes, and the record now says so in plain words: the example is corrected where it is wrong, and the existing step that updates such guides carries it to installed agents. Letting the service accept the old form was the other way; it would have weakened a check to excuse a wrong example.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 2f85ed6b. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The route asks for a title and a description, and the example now gives both.
2. All three installed copies are reached by the exact old line; an edited line stays.
3. The stamp of a copy follows as it does for the other guide that is updated in this way.

Tier 1. Runtime file: src/commands/init.ts, src/core/PostUpdateMigrator.ts. Test file: tests/unit/approval-where-required-skill-text.test.ts.

- **Harm removed.** The example in the memory guide left out two required parts of a lesson. Following it led to a refusal. Reported on 15 December 2026.
- **Smallest change.** Give the example a title and a description, and replace the exact old example in existing guides.
- **Left out on purpose.** The service still checks every lesson. The update leaves personal instructions and existing memories alone.
- **Over-block and under-block.** A personally rewritten example may still need a correction by its author.
- **Failure.** The existing updater records errors if it cannot write a guide.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The updater checks the guides in the local agent home. It does not submit a lesson.
- **External surfaces.** The agent sees an example in the instructions for tidying memory.
- **Rollback.** Revert the commit. A guide that was already corrected keeps its example, which stays valid for the service. No state repair.

### Seen before

- **Searched:** I compared the example with the receiving service, the evidence rules, the three installed copies and pending changes.
- **Found:** The service requires a title and description. The old example supplied an insight instead. The service can derive a supporting note from the required text.
- **Differs:** Installing a missing guide would leave old copies untouched, so the updater also replaces the exact example.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is it shown that the corrected example is accepted?** The case reads the example from a fresh guide and puts it through the same function with which the service prepares the evidence, and it checks both required texts. It does not send a lesson, because that would write one into a memory. The old example fails there.
- **Is a revert really enough to undo it?** For the code, yes. A guide that was already corrected keeps the corrected example after a revert, which stays valid, because the service asks for the same two texts. The section about undoing now says that.
- **Is this the simplest robust way?** Yes, and the record now says so in plain words: the example is corrected where it is wrong, and the existing step that updates such guides carries it to installed agents. Letting the service accept the old form was the other way; it would have weakened a check to excuse a wrong example.

### Framework generality

The update checks the shared guide and its copies for Claude Code and Codex.

## Member: An archived project is not a second one

- **Harm:** on 13 December 2026 a conversation had two archived projects and one new one. The overview of the Chief of Staff still called it ambiguous and showed the name of an archived project. Nobody could repair that by hand, because the conversation can not be taken off an archived record.
- **Smallest change:** archived projects are left out when the overview counts, names and lists the projects of a conversation, as long as another project is there.
- **Left out on purpose:** every record of a project, the rule that two projects which are not archived are a question, and the matching of progress to a project, which also counts archived ones and is noted as a finding of its own.

### Summary of the change

buildProjectCoverage filters the projects of a conversation by status !== archived. With at least one left, title, projectIds and disposition come from those; with none left, the archived ones are listed and no longer count as ambiguous. Tier 1.

### Decision-point inventory

One, already there: whether a conversation is ambiguous. It is shown and stops nothing.

### 1. Over-block

None. The overview refuses nothing.

### 2. Under-block

A finished or abandoned project beside an active one still counts as a question. Archiving it is the way out.

### 3. Level-of-abstraction fit

Simplest sound route: the function that groups the projects by conversation, because the count, the title and the list all come from it.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

GET /chief-of-staff is the only reader. src/server/routes.ts is not changed.

### 6. External surfaces

The rows of projectCoverage in GET /chief-of-staff. No new field, no route, no setting and no stored data.

### 7. Multi-machine posture

The overview is built from the records this machine already holds, as before. Nothing is sent.

### 8. Rollback cost

Revert the commit. No record is changed.

### Conclusion

Archiving a project settles which one a conversation is about. On 25 December 2026, outside the test runner, with made-up projects: two archived and one new project were called ambiguous before, and are shown as the new project now.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed. Nothing repeats by itself.

### Evidence pointers

tests/unit/chief-of-staff-archived-project.test.ts. On 25 December 2026, outside the test runner, with made-up projects: two archived and one new project were called ambiguous before, and are shown as the new project now.

### Seen before

- **Searched:** the overview, the list of projects, the matching of progress in the same file, open changes and changes not yet landed.
- **Found:** another list of projects already shows only the active one in this case.
- **Differs:** no earlier change touches the count in this overview.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **An Instar Agent Always Serves a Team.** Who may read GET /chief-of-staff is decided before this function and is not changed. The function gets the same projects as before and shows fewer of them: an archived one no longer lends its name or its id to a conversation that has another project. Nobody sees a project they did not see before.

### Second-pass review

**Reviewer:** Ladder Operations, a session that did not write the change. Increasing Throughput, which gave the start, read it too.

**Verdict:** pass on the code, by reading, on 25 December 2026.

1. Only archived projects leave the count. Archiving is the one step by which somebody says "this no longer belongs here".
2. "Completed" or "abandoned" beside an active project may be a real mix-up. There archiving is the way out, and now it works.
3. The matching of progress in the same file is rightly not touched. It can start notices, so it is a change of its own with its own harm.

Tier 1. Runtime file: src/core/ChiefOfStaffProjectProgress.ts. Test file: tests/unit/chief-of-staff-archived-project.test.ts.

- **Harm removed.** On 13 December 2026 a conversation had two archived projects and one new one. The overview of the Chief of Staff still called it ambiguous and showed the name of an archived project. Nobody could repair that by hand, because the conversation can not be taken off an archived record.
- **Smallest change.** Archived projects are left out when the overview counts, names and lists the projects of a conversation, as long as another project is there.
- **Left out on purpose.** Every record of a project, the rule that two projects which are not archived are a question, and the matching of progress to a project, which also counts archived ones and is noted as a finding of its own.
- **Over-block and under-block.** Less: a conversation with one project beside archived ones is no longer called ambiguous.
- **Failure.** If a project has no state at all, it counts as before.
- **Does the server wait?** None. The same lists are read once.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The overview is built from the records this machine already holds, as before. Nothing is sent.
- **External surfaces.** The rows of projectCoverage in GET /chief-of-staff. No new field, no route, no setting and no stored data.
- **Rollback.** Revert the commit. No record is changed.

### Seen before

- **Searched:** the overview, the list of projects, the matching of progress in the same file, open changes and changes not yet landed.
- **Found:** another list of projects already shows only the active one in this case.
- **Differs:** no earlier change touches the count in this overview.

### Constitution check

One completed run on this text on 25 December 2026, 112 standards, one possible point, answered here; the code stays.

- **An Instar Agent Always Serves a Team.** Who may read GET /chief-of-staff is decided before this function and is not changed. The function gets the same projects as before and shows fewer of them: an archived one no longer lends its name or its id to a conversation that has another project. Nobody sees a project they did not see before.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

## Member: The desktop helper may wait for work

- **Harm:** The watchdog stopped a helper that was supposed to wait quietly for work. Its tools disappeared from the conversation. Reported on 16 December 2026.
- **Smallest change:** Recognize the direct launcher and the two steps that start the named desktop tool.
- **Left out on purpose:** The watchdog still checks other commands, including work the helper starts.

### Summary of the change

isMcpLauncher recognizes npm exec @wonderwhy-er/desktop-commander@latest. isMcpServerChild recognizes desktop-commander within the existing two-step ancestry check. The bin entry in DesktopCommanderMCP package.json version 0.3.9 maps desktop-commander to dist/index.js. Tier 1.

### Decision-point inventory

The decision concerns one process at a time.

### 1. Over-block

A different spelling or version can still be interrupted.

### 2. Under-block

Even a stalled instance of the recognized tool can be left alone. Unrelated work below it stays eligible for review.

### 3. Level-of-abstraction fit

Simplest sound route: The existing launcher and child checks already know how to trace the named startup steps back to Claude Code.

### Framework generality

The launcher must be a direct child of Claude Code. Other programs keep their current checks.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The existing two-step limit and the rules for the document helpers stay in place.

### 6. External surfaces

The agent keeps access to the waiting tool. There is no new notice.

### 7. Multi-machine posture

The watchdog uses the local process list. It sends nothing to another machine.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The launcher and the tool can wait together while unrelated work still gets checked. The report of 16 December 2026 described the loss of desktop tools after the watchdog interrupted the waiting helper.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. There is no new timer, recurring task or automatic retry.

### Evidence pointers

tests/unit/session-watchdog-poll-loop-wiring.test.ts. The report of 16 December 2026 described the loss of desktop tools after the watchdog interrupted the waiting helper.

### Seen before

- **Searched:** I compared both reports with the helper checks on the main branch and the earlier watchdog change.
- **Found:** The earlier rule recognized a family of document helpers. The Desktop Commander package lists desktop-commander as its executable.
- **Differs:** Protecting only the launcher would leave the shell and the actual tool open to interruption.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is the limit of two steps between the launcher and the tool without a reason?** The limit is not new. It is the rule that already protects such helpers, and this change keeps it on purpose. The normal start of this tool fits in it: launcher, shell, tool. A helper behind one more wrapper is looked at as before, by the review that exists for that.
- **Is a helper of another agent program left without protection?** The rule was written for the program whose helper was ended, and this change does not widen it. For another program nothing like that has been seen. If it is, it gets its own change with its own evidence.
- **Can a tool that really hangs stay because its name fits?** Yes, and the record says so. The same holds today for every helper on this list. Such a tool waits without doing anything, and it ends with the agent program that started it. Ending a tool that works, in the middle of a conversation, is the harm that was seen.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at f189c33e. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The launcher counts only in the exact form that was seen, and the two programs it starts only when that launcher belongs directly to Claude.
2. Unrelated work at any place below is still found. Other names, other programs and further arguments are judged as before.
3. If the tool is one day started with a fixed version instead of "latest", it is looked at as before this change.

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts. Test file: tests/unit/session-watchdog-poll-loop-wiring.test.ts.

- **Harm removed.** The watchdog stopped a helper that was supposed to wait quietly for work. Its tools disappeared from the conversation. Reported on 16 December 2026.
- **Smallest change.** Recognize the direct launcher and the two steps that start the named desktop tool.
- **Left out on purpose.** The watchdog still checks other commands, including work the helper starts.
- **Over-block and under-block.** An unrelated command cannot qualify by mentioning the package.
- **Failure.** A different launch command receives the usual checks.
- **Does the server wait?** The server has no new wait.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The watchdog uses the local process list. It sends nothing to another machine.
- **External surfaces.** The agent keeps access to the waiting tool. There is no new notice.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** I compared both reports with the helper checks on the main branch and the earlier watchdog change.
- **Found:** The earlier rule recognized a family of document helpers. The Desktop Commander package lists desktop-commander as its executable.
- **Differs:** Protecting only the launcher would leave the shell and the actual tool open to interruption.

### Constitution check

One completed run, 112 standards, three possible points, answered here; the code stays.

- **Is the limit of two steps between the launcher and the tool without a reason?** The limit is not new. It is the rule that already protects such helpers, and this change keeps it on purpose. The normal start of this tool fits in it: launcher, shell, tool. A helper behind one more wrapper is looked at as before, by the review that exists for that.
- **Is a helper of another agent program left without protection?** The rule was written for the program whose helper was ended, and this change does not widen it. For another program nothing like that has been seen. If it is, it gets its own change with its own evidence.
- **Can a tool that really hangs stay because its name fits?** Yes, and the record says so. The same holds today for every helper on this list. Such a tool waits without doing anything, and it ends with the agent program that started it. Ending a tool that works, in the middle of a conversation, is the harm that was seen.

### Framework generality

The launcher must be a direct child of Claude Code. Other programs keep their current checks.

## Member: Ordinary Slack talk brings no refusal

- **Harm:** in a Slack channel where the agent only listens, a person who is not on its allowed list got the private notice "You're not authorized to interact with this agent." after every ordinary message to other people. Reported on 18 and 19 June 2026, and the same place was unchanged on 25 December.
- **Smallest change:** the notice is sent only when the person addressed the agent: a direct message, a mention, or the conversations command.
- **Left out on purpose:** who is allowed, the permission check behind it, the commands, and the refusal itself. A person who is not on the list still reaches nothing.

### Summary of the change

SlackAdapter: the direct-message and command flags are computed before the first authorization check, and postEphemeral runs only for a direct message, a mention or the conversations command. The return stays unconditional. Tier 1.

### Decision-point inventory

None. The decision to refuse is the same; only the notice depends on being addressed.

### 1. Over-block

None. Nobody is refused who was not refused before.

### 2. Under-block

None. Every refused message ends at the same return as before.

### 3. Level-of-abstraction fit

Simplest sound route: the adapter, because the notice is sent there, before any later check.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the message is stopped before any of them.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The later permission check already stays silent for messages that address nobody. Both now agree.

### 6. External surfaces

One private Slack notice, sent less often.

### 7. Multi-machine posture

Each machine that holds a Slack connection decides for its own messages. Nothing is stored or shared.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A person who did not talk to the agent is not told off by it. One report of 18 and 19 June 2026 of a notice after every ordinary channel message. The path was followed in the code on 25 December: the notice was sent before anybody asked whether the agent had been addressed.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop, timer or stored state.

### Evidence pointers

tests/unit/slack-permission-enforce.test.ts. One report of 18 and 19 June 2026 of a notice after every ordinary channel message. The path was followed in the code on 25 December: the notice was sent before anybody asked whether the agent had been addressed.

### Seen before

- **Searched:** earlier repairs of refusals in Slack and open changes in the same file.
- **Found:** a later check already stays silent when nobody addressed the agent.
- **Differs:** this older check stands in front of it and did not ask.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is there a proof through the real Slack surface?** Not yet, and the record says so. The cases drive the real adapter with messages as Slack delivers them, up to the point where a notice would be sent. A real workspace would need a second person who is not on the list to write there, and that would send a notice to a person for a test. After the installation the log of a running Slack connection is looked at once: ordinary talk must bring no notice there.

### Second-pass review

**Reviewer:** No Security Stalls, a session that did not write the change, read the code at 88864d0f. Increasing Throughput gave the order and read it as well, which is not an independent reading.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. The decision is untouched: whoever is not on the list ends at the same return, addressed or not, before the permission check, the commands and the session.
2. "Addressed" is the same expression that the adapter already uses a few lines below.
3. Known price: where the agent answers every message without a mention, a person who is not on the list gets no reason unless they mention the agent.
4. Known limit: before the agent knows its own Slack name after a start, a mention is not recognised and brings no notice.

Tier 1. Runtime file: src/messaging/slack/SlackAdapter.ts. Test file: tests/unit/slack-permission-enforce.test.ts.

- **Harm removed.** In a Slack channel where the agent only listens, a person who is not on its allowed list got the private notice "You're not authorized to interact with this agent." after every ordinary message to other people. Reported on 18 and 19 June 2026, and the same place was unchanged on 25 December.
- **Smallest change.** The notice is sent only when the person addressed the agent: a direct message, a mention, or the conversations command.
- **Left out on purpose.** Who is allowed, the permission check behind it, the commands, and the refusal itself. A person who is not on the list still reaches nothing.
- **Over-block and under-block.** None. The same messages are refused as before.
- **Failure.** If the agent does not know its own Slack name yet, a mention brings no notice; the message is refused all the same.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine that holds a Slack connection decides for its own messages. Nothing is stored or shared.
- **External surfaces.** One private Slack notice, sent less often.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** earlier repairs of refusals in Slack and open changes in the same file.
- **Found:** a later check already stays silent when nobody addressed the agent.
- **Differs:** this older check stands in front of it and did not ask.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is there a proof through the real Slack surface?** Not yet, and the record says so. The cases drive the real adapter with messages as Slack delivers them, up to the point where a notice would be sent. A real workspace would need a second person who is not on the list to write there, and that would send a notice to a person for a test. After the installation the log of a running Slack connection is looked at once: ordinary talk must bring no notice there.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the message is stopped before any of them.

## Member: Git backups leave local files out

- **Harm:** the Git backup has rules for files that stay on the machine. They were written only when the folder had no ignore file yet. Shown on 25 December 2026 with a made-up folder.
- **Smallest change:** an ignore file that is there gets the missing rules, and before every commit and every upload Git itself is asked for the names. If one of these files is among them, the commit or the upload stops.
- **Left out on purpose:** every existing copy, every key, the ignore rules of the owner, which files belong in a backup, and the times at which one is made.

### Summary of the change

init adds every missing rule of its own; commit refuses staged local files and takes them off the stage; both ways to send ask Git for the names in the outgoing history first. Tier 1, the lightest of the review levels: two files, no stored data, undone by a revert.

### Decision-point inventory

Two: whether a staged file may be committed, and whether a history may be sent. Both go by the shared list of names, not by a guess.

### 1. Over-block

A copy whose history already holds such a file is not sent any more. A commit on the machine can have been made before that.

### 2. Under-block

Names are compared, not contents. A key saved under another name is not seen.

### 3. Level-of-abstraction fit

Simplest sound route: the class that makes the commit and the push, and the recommended backup that uses it.

### Framework generality

No difference: the Git backup is the same for an agent on claude-code, codex-cli or gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The recommended backup asks the same check before it sends. The automatic backup goes on as before and stops only for such a file.

### 6. External surfaces

The Git backup of the agent folder. No route, request format, limit or screen changes.

### 7. Multi-machine posture

Each machine checks its own copy before it sends it. Nothing new is stored, and the machines need not agree on anything.

### 8. Rollback cost

Revert the commit. Added ignore rules stay in the file and do no harm.

### Conclusion

Settings, machine keys and the secret store stay out of a Git backup, also if an ignore file was there before. Made-up folders and made-up contents only. A bare repository on the same disk stood in for the destination. Nothing went over a network, and no real copy was opened.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No request, timer or loop is added.

### Evidence pointers

tests/unit/git-state-own-rules.test.ts. Made-up folders and made-up contents only. A bare repository on the same disk stood in for the destination. Nothing went over a network, and no real copy was opened.

### Seen before

- **Searched:** both places that make or send a Git backup, the shared list of key files, the tests of both, open pull requests and waiting changes.
- **Found:** the list of key files exists already. It is used here and not written a second time.
- **Joins:** no waiting change touches the same places.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Do agents that are already installed get it (Migration Parity)?** Yes. The protection is the check by names before every commit and every upload, and it runs in the program itself, so it reaches every agent with the update. The rules in the ignore file only make such a stop rare. Nobody's existing file is rewritten by the update.
- **Must a whole commit stop for one file (Judgment Within Floors)?** It stops once. The file is taken off the stage, so the next commit goes on with everything else; a case covers that. To commit the rest without a word would hide from the owner that one of their rules takes a private file in.

### Second-pass review

**Reviewer:** Identity and Security Levels (non-author), code reading of 5f57c519 on 25 December 2026. Ladder Operations (non-author), reading of the two later lines, a567235f, on the same day. Claude Builder One wrote the code, the tests and this record.

**Verdict:** PASS on the code

1. Missing rules are added to an ignore file that is there, and the owner's own lines stay.
2. Git itself is asked for the names, before a commit and before every upload, also for files that were removed later.
3. A stopped upload leaves the history as it is; a stopped commit takes the file off the stage. The automatic backup leaves one general line in the log.
4. Made-up folders only were used, and no existing copy was opened.
5. The public words are the ones agreed with the reviewer.
6. After a joined run with another change, the ignore rules keep the line config.json beside config.json*. Another test looks for that exact line. Nothing is less protected, and one case here got the same extra line.

Tier 1. Runtime file: src/core/GitStateManager.ts, src/recommended/githubBackup.ts. Test file: tests/unit/git-state-own-rules.test.ts.

- **Harm removed.** The Git backup has rules for files that stay on the machine. They were written only when the folder had no ignore file yet. Shown on 25 December 2026 with a made-up folder.
- **Smallest change.** An ignore file that is there gets the missing rules, and before every commit and every upload Git itself is asked for the names. If one of these files is among them, the commit or the upload stops.
- **Left out on purpose.** Every existing copy, every key, the ignore rules of the owner, which files belong in a backup, and the times at which one is made.
- **Over-block and under-block.** Over-block: a copy whose history holds one of these files is no longer sent until somebody decides what to do with it. That is meant. Under-block: only names are compared; the same content under another name is not seen.
- **Failure.** If Git cannot answer, the backup stops. An automatic backup that stops leaves one general line in the log, without file names.
- **Does the server wait?** No.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks its own copy before it sends it. Nothing new is stored, and the machines need not agree on anything.
- **External surfaces.** The Git backup of the agent folder. No route, request format, limit or screen changes.
- **Rollback.** Revert the commit. Added ignore rules stay in the file and do no harm.

### Seen before

- **Searched:** both places that make or send a Git backup, the shared list of key files, the tests of both, open pull requests and waiting changes.
- **Found:** the list of key files exists already. It is used here and not written a second time.
- **Joins:** no waiting change touches the same places.

### Constitution check

One completed run, 112 standards, two possible points, answered here; the code stays.

- **Do agents that are already installed get it (Migration Parity)?** Yes. The protection is the check by names before every commit and every upload, and it runs in the program itself, so it reaches every agent with the update. The rules in the ignore file only make such a stop rare. Nobody's existing file is rewritten by the update.
- **Must a whole commit stop for one file (Judgment Within Floors)?** It stops once. The file is taken off the stage, so the next commit goes on with everything else; a case covers that. To commit the rest without a word would hide from the owner that one of their rules takes a private file in.

### Framework generality

No difference: the Git backup is the same for an agent on claude-code, codex-cli or gemini-cli.
