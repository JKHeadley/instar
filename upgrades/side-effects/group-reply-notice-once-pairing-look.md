# Side-Effects Review — Group: a notice about an undelivered reply is recorded once, and a look at a pairing asks nobody

**Version / slug:** `group-reply-notice-once-pairing-look`

**Change class:** correction — corrects: observed: on 26 December 2026 about 125 open notices about unconfirmed replies had been recorded about 18,400 times, each time by writing the whole notice list again; on 26 December 2026, in the code, reading the state of a pairing with another agent was sorted as a change and therefore waited for an approval; on 26 December 2026 the check of a finished package refused a review whose reviewer line held the word "spending", because it found "pending" inside it — surface: the notice about a reply that may not have arrived and the check in front of the tools that talk to other agents and the check of review papers before a change is published

1. **Harm, one per member:** (1) The scan raised the same notice about the same old reply again at every pass for seven days, and each time the whole notice list was written anew. A notice closed by hand came back. (2) An agent that wanted to know whether its pairing with another agent is done needed an approval for the look, as if it were starting a pairing. The owner could get a question about nothing. Read in the code; how often it happened was not counted. (3) Before a change is published, a check looks whether its review names a reader. It refused the line when "pending" stood anywhere in it, also inside "spending". Seen once, on 26 December 2026; the review was there, and the package had to be made again.
2. **Smallest change:** (1) The reporter returns before the write when the notice already has the same words and the same state. (2) One condition: exactly the pairing tool with exactly the action "status" counts as a read, beside the rule that already does the same for the list of trusted agents. (3) The word "pending" counts only as a word of its own.
3. **Left out:** (1) Notices of a running conversation, the closing after a confirmed delivery, and the clean-up after fourteen days. (2) Inviting, starting, verifying and refusing a pairing, a missing or unknown action, and every rule about who may do them. (3) Every other rule for that line: an empty one, a placeholder and "pending" itself are refused as before.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The scan leaves a notice alone that already says the same | group-reply-notice-once-pairing-look.md | upgrades/side-effects/reply-notice-once-pairing-look.eli16.md |
| Exactly the pairing tool with exactly the action status counts as a read | group-reply-notice-once-pairing-look.md | upgrades/side-effects/reply-notice-once-pairing-look.eli16.md |
| The check of review papers looks for the whole word pending | group-reply-notice-once-pairing-look.md | upgrades/side-effects/reply-notice-once-pairing-look.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen in use or in the code, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A repeat of the same notice is no longer counted. Nothing decides on that count. A person who wants to be asked even about a look at a pairing is no longer asked in this one case. A reviewer line that holds "pending" as a word in another sense is still refused, as before.
2. **Under-block:** Notices that are already there end by the ordinary clean-up.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member may change anything it could not change before. One reading call, the state of a pairing, no longer asks for an approval. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The line that tells the session which wrote the reply is separate and stays. Every other form of the pairing tool asks as before, also a missing action or one that is written differently. The check gives the same messages as before.
6. **External surfaces:** the list of notices: one about each unconfirmed reply, written again only when something changes; the check in front of the tools that talk to other agents: one question less; nothing for users; the check of review papers for people who develop instar.
7. **Multi-machine posture:** as in the members' records: each server reports its own delivery records, each machine sorts its own tool calls, and the check of review papers reads the files of the change it is run on.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The scan for unconfirmed replies belongs to the server. The check in front of the tools is asked for sessions of claude-code and of codex-cli alike, and the check of review papers reads the same files for every framework.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The notice about an undelivered reply: without the change exactly the two new cases of fifteen fail. With it, joined with the main branch of 26 December, 13 unit, 49 integration and 40 end-to-end cases pass, none pending.
- The look at a pairing: without the change exactly the two planned cases of 61 fail. With it, joined with the main branch of 26 December, 966 unit, 109 integration and 15 end-to-end cases pass; 9 more are switched off in the main branch itself.
- The check of review papers: without the change exactly one of twenty cases fails. With it, joined with the main branch of 26 December, 1183 unit, 46 integration and 14 end-to-end cases pass, none skipped.

## 6b. Operator-surface quality

No new text or button. An existing notice is written less often, and one closed by hand stays closed.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. An existing scan writes less often.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, every run completed; every point is answered in the member's record: one run for the notice about an undelivered reply, three findings, all answered in the record, one run for the look at a pairing, one possible point, answered in the record, one run for the check of review papers, two possible points, both answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A notice about an undelivered reply is recorded once

Tier 1. Files: src/messaging/telegram-origin/SessionDeliveryReporter.ts, tests/integration/session-delivery-reporting.test.ts, upgrades/next/held-reply-notice-once.md (release note).

- **Harm removed.** About 18,400 repeated records for about 125 notices, each a synchronous write of a 1.8 MB list; notices kept a week longer than intended; a notice closed by hand reopened at the next pass.
- **Smallest change.** The reporter returns before the write when the scan finds a notice with the same summary and the same state.
- **Left out on purpose.** No special end for unconfirmed replies: the general clean-up ends every untouched notice after fourteen days. No session name in the notice: the scan already tells the session that wrote the reply.

### Review

- **Over-block.** A repeat is no longer counted, so the notice's count of sightings stays at the number of changes. Nothing decides on that count for this kind of notice.
- **Under-block.** Existing notices whose record is already gone are not touched; they end by the clean-up.
- **Closed by hand.** Stays closed while the finding is the same. A new state opens it again.
- **Live failures.** Not affected: only the scan is compared. A failure of a running conversation is always recorded and reported.
- **Confirmed later.** The closing comes before the comparison and is unchanged.
- **Restart.** The notice is read from the saved list, so the first pass after a start is quiet too.
- **Notice gone from the list.** Then nothing matches and it is recorded again, as before.
- **Level of abstraction.** The general admission of notices counts repeats on purpose, because other producers raise them for a condition that is still there. Here the producer knows that it only reads the same record again.
- **Signal and authority.** See docs/signal-vs-authority.md. Nothing is blocked; a repeated signal is dropped.
- **Interactions.** The scan's line to the session runs after this step and is separate.
- **External surfaces.** None. The scan never posted these notices.
- **Multi-machine posture.** Machine-local by design: each server reports its own delivery records. A merged view shows the same notices, with an older time of last sighting.
- **Rollback.** Revert the commit. No stored form changes.

### Seen before

- **Searched:** the reporter's history and tests, the scan and its query, the admission, expiry and closing of notices.
- **Found:** the scan was made silent earlier so that it posts nothing; the repeated record behind it stayed.
- **Differs:** nothing is suppressed for a reader; only the repeated write goes.

### Constitution check

One run: three findings, no change to the code.

- **Verify the State, Not Its Symbol.** Partly right. The notice stores the state only inside its text, so the text is what can be compared; both the words and the state are. If a later version words the notice differently, each open one is recorded once more, and a closed one comes back once. Today that happens at every pass. A notice never changes its topic: the reply's destination is sealed.
- **Close the Loop; Judgment Within Floors.** The fourteen days are the existing rule for every automatic notice and are not set here. This change only stops a re-read from starting them again. The session that wrote the reply is told on its own way, and the reply's record is kept as long as before.

### Framework generality

The scan belongs to the server and is the same for every engine of a session (claude-code, codex-cli, gemini-cli).

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: Looking at the state of a pairing needs no approval

- **Harm:** an agent wants to know whether its pairing with another agent is done. That question changes nothing. It was treated like starting or refusing a pairing, so it needed an approval by the owner or was refused. The agent could not say where the pairing stood, and the owner could get a question about nothing.
- **Smallest change:** one condition: exactly the pairing tool with exactly the action "status" counts as a read, beside the line that already does the same for the list of trusted agents.
- **Left out on purpose:** inviting, starting, verifying and refusing a pairing, a missing or unknown action, and every rule about who may do them.

### Summary of the change

deriveEffect gives the operation "read" for mcp__threadline__threadline_pair when input.action is exactly the string "status", and marks the call as matched. decideAdmission then answers "not gated, read". All other values of action keep the former sorting.

### Decision-point inventory

The comparison is exact: same tool name, same word, a string. No list of similar words is used.

### 1. Over-block

Less is refused than before: one read.

### 2. Under-block

A changing call cannot use the word "status", because the tool itself does nothing but read for it.

### 3. Level-of-abstraction fit

Simplest sound route: the table that sorts the tools, because the neighbouring read stands there too.

### Framework generality

No difference: the table is asked for sessions of claude-code and of codex-cli alike.

### 4. Signal and authority

No permission to change anything is given. One reading call leaves the approval, by an exact comparison. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made and no model is called. The action is compared as an exact word.

### 5. Interactions

Another change of the same file that sorts more reads joins without a conflict of meaning. The sentences on the approval card are not touched.

### 6. External surfaces

The check in front of the tools that talk to other agents. No page, route or setting changes.

### 7. Multi-machine posture

Each machine asks its own program. Nothing is stored or sent.

### 8. Rollback cost

Revert the commit. The look asks for an approval again.

### Conclusion

A look is a look. Every step of a pairing is still a decision of the owner. Read in the code and tried in the tests on 26 December 2026. How often an agent asked for the status was not counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing is left open: the call answers and ends.

### Evidence pointers

tests/unit/trust-journey-governed-effects.test.ts. Read in the code and tried in the tests on 26 December 2026. How often an agent asked for the status was not counted.

### Seen before

- **Searched:** the table that sorts the tools, every place that uses its answer, the tests and open changes.
- **Found:** the neighbouring rule for the trust list, made for the same reason; the pairing status was left out there.
- **Not a repeat:** no open or landed change sorts the pairing status.

### Constitution check

One completed run on 26 December 2026: 113 rules were checked. The result is one possible point and no certain fault, answered here:

- **An Instar Agent Always Serves a Team.** The point asks who may look at the state of a pairing. This change does not decide that, and it opens nothing: the tool runs only inside a session of the agent itself, with the key of that agent, and who may work with the agent is settled before a session acts at all. What falls away is only the extra question before a tool call. The list of trusted agents, which shows at least as much, has been read without this question before. Inviting, verifying and refusing a pairing still ask, and so does every call whose action is missing or unknown.

What this record does not prove: how often the question will be missed or not. After the installation the state of one pairing is read once, and no question may appear.

### Second-pass review

**Reviewer:** Identity and Security Levels and Ladder Operations, two separate sessions that did not write the code.

**Verdict:** PASS on the code from both, on 26 December 2026, by reading the whole change beside the former files. The proof is the runs named in this record, not this reading.

1. Only the exact pairing tool with the action equal to the word "status" becomes a read, with or without the other agent named.
2. Invitations, starts, approvals, verification, refusals and trust changes keep their checks.
3. Every other spelling stays governed, and the tests say so.

Tier 1. Runtime file: src/data/effect-kinds.ts. Test file: tests/unit/trust-journey-governed-effects.test.ts.

- **Harm removed.** An agent wants to know whether its pairing with another agent is done. That question changes nothing. It was treated like starting or refusing a pairing, so it needed an approval by the owner or was refused. The agent could not say where the pairing stood, and the owner could get a question about nothing.
- **Smallest change.** One condition: exactly the pairing tool with exactly the action "status" counts as a read, beside the line that already does the same for the list of trusted agents.
- **Left out on purpose.** Inviting, starting, verifying and refusing a pairing, a missing or unknown action, and every rule about who may do them.
- **Over-block and under-block.** A person who wants to be asked even about a look is no longer asked in this one case. Nothing leaves the machine by it.
- **Failure.** If the action cannot be read as exactly "status", the call is treated as a change and asks, as before.
- **Does the server wait?** No. One needless wait is gone.
- **Layer and authority.** No permission to change anything is given. One reading call leaves the approval, by an exact comparison. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine asks its own program. Nothing is stored or sent.
- **External surfaces.** The check in front of the tools that talk to other agents. No page, route or setting changes.
- **Rollback.** Revert the commit. The look asks for an approval again.

### Seen before

- **Searched:** the table that sorts the tools, every place that uses its answer, the tests and open changes.
- **Found:** the neighbouring rule for the trust list, made for the same reason; the pairing status was left out there.
- **Not a repeat:** no open or landed change sorts the pairing status.

### Constitution check

One completed run on 26 December 2026: 113 rules were checked. The result is one possible point and no certain fault, answered here:

- **An Instar Agent Always Serves a Team.** The point asks who may look at the state of a pairing. This change does not decide that, and it opens nothing: the tool runs only inside a session of the agent itself, with the key of that agent, and who may work with the agent is settled before a session acts at all. What falls away is only the extra question before a tool call. The list of trusted agents, which shows at least as much, has been read without this question before. Inviting, verifying and refusing a pairing still ask, and so does every call whose action is missing or unknown.

What this record does not prove: how often the question will be missed or not. After the installation the state of one pairing is read once, and no question may appear.

### Framework generality

No difference: the table is asked for sessions of claude-code and of codex-cli alike.

## Member: A reviewer line may hold the word spending

- **Harm:** before a change is published, a check looks whether its review names a reviewer. It refused the line when "pending" stood anywhere in it, also inside "spending". Seen once, on 26 December 2026; the review was there, and the package had to be made again.
- **Smallest change:** "pending" counts only as a word of its own.
- **Left out on purpose:** every other rule for the reviewer line: an empty one, a placeholder and "pending" itself are refused as before.

### Summary of the change

secondPassReviewerNamed looks for "pending" as a word of its own. Tier 1.

### Decision-point inventory

One: whether a reviewer line still says that the review is missing.

### 1. Over-block

This change removes one. No other is known.

### 2. Under-block

None added: every line refused before for the word itself is still refused.

### 3. Level-of-abstraction fit

Simplest sound route: the one function that reads the reviewer line.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the check reads the same papers for each.

### 4. Signal and authority

The check keeps its authority to stop a change without a review. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The checks before a commit and before publishing use the same function.

### 6. External surfaces

None for users. The check gives the same messages as before.

### 7. Multi-machine posture

None. The check reads files of the change it is run on.

### 8. Rollback cost

Revert the commit.

### Conclusion

A named reviewer is no longer taken for a missing one. Nothing was measured. The refusal was seen once.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. None needed: no timer, no loop, no stored state.

### Evidence pointers

tests/unit/instar-dev-trace.test.ts. Nothing was measured. The refusal was seen once.

### Seen before

- **Searched:** the check, its tests, the other checks for the same mistake, what has landed on this file, and open changes.
- **Found:** no other check in the scripts folder looks for a word this way.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Is a line refused that names a reviewer and holds the word "pending" in another sense?** Yes, as before. This change makes the refusal rarer and adds none. The check answers at once and says which line it means, so the writer changes one word. Judging the sense of the line would need a model for a form that has one simple rule.
- **Was the fault itself seen to stop?** The new line in the test is the refused line, given to the same function that the check of a package uses. It fails without the change and passes with it. The run is named in this record.

### Second-pass review

**Reviewer:** No Security Stalls, which did not build the change and read the code.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. One line changes, and "pending" now counts as a whole word only.
2. The refusals that must stay are in the same case.
3. No other check in the scripts folder has the same fault.

Tier 1. Runtime file: scripts/lib/instar-dev-trace.mjs. Test file: tests/unit/instar-dev-trace.test.ts.

- **Harm removed.** Before a change is published, a check looks whether its review names a reviewer. It refused the line when "pending" stood anywhere in it, also inside "spending". Seen once, on 26 December 2026; the review was there, and the package had to be made again.
- **Smallest change.** "pending" counts only as a word of its own.
- **Left out on purpose.** Every other rule for the reviewer line: an empty one, a placeholder and "pending" itself are refused as before.
- **Over-block and under-block.** A line that means "nobody yet" in other words was accepted before and still is.
- **Failure.** None. It is one comparison of text.
- **Does the server wait?** No. It is a script for development, not part of the server.
- **Layer and authority.** The check keeps its authority to stop a change without a review. See docs/signal-vs-authority.md.
- **Multi-machine posture.** None. The check reads files of the change it is run on.
- **External surfaces.** None for users. The check gives the same messages as before.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the check, its tests, the other checks for the same mistake, what has landed on this file, and open changes.
- **Found:** no other check in the scripts folder looks for a word this way.
- **Differs:** nothing prior differs.

### Constitution check

One completed run, 113 standards, two possible points, both answered here; the code stays.

- **Is a line refused that names a reviewer and holds the word "pending" in another sense?** Yes, as before. This change makes the refusal rarer and adds none. The check answers at once and says which line it means, so the writer changes one word. Judging the sense of the line would need a model for a form that has one simple rule.
- **Was the fault itself seen to stop?** The new line in the test is the refused line, given to the same function that the check of a package uses. It fails without the change and passes with it. The run is named in this record.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the check reads the same papers for each.
