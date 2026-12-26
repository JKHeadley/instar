# Side-Effects Review — Group: slow database calls are named, and a message says first whether you are needed

**Version / slug:** `group-slow-calls-named-first-line-says-it`

**Change class:** correction — corrects: observed: 85 of 103 seconds of server freezes in one evening lay in no recorded call; on 25 December 2026 a status message to the owner said only at its very end that no action was needed — surface: the record of slow calls names database calls and who made them and docs/DESIGN-STANDARD.md, rule DS-WORDS-6

1. **Harm, one per member:** (1) The server stands still and its own record cannot say why. In one evening there were 54 freezes with 103 seconds together, and 85 of these seconds lay in no recorded call. (2) The design standard told writers to put the action last. On 25 December 2026 a long status message followed that order: only its very last line said that no action was needed, so the owner had to read all of it to learn that.
2. **Smallest change:** (1) The present wrapper of the recorder is put on seven more functions, those of the database module that answer in the main thread of the server. (2) Rule DS-WORDS-6 asks for what happened and what to do, or that nothing is needed, on the first line. Rule 8 of the older UX standard and its examples say the same now.
3. **Left out:** (1) Changing any database call. Opening a database and reading one row by row in a loop stay unseen, so an empty record does not clear the databases. (2) No automatic check, and no other rule. The agent instructions still name the action as the last point, and the fixed notices keep their present wording; both are tracked as S1294 and S1293 and decided on 2 January 2027.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Seven functions of the database module go through the recorder that files and programs already use | group-slow-calls-named-first-line-says-it.md | upgrades/side-effects/slow-calls-named-first-line-says-it.eli16.md |
| The written rule for messages asks for the outcome and what to do on the first line | group-slow-calls-named-first-line-says-it.md | upgrades/side-effects/slow-calls-named-first-line-says-it.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the record of slow calls its present switch, which turns the whole record off; for the rule there is none. A revert removes either.

## Side-effects questions

1. **Over-block:** The recorder decides and refuses nothing. Slow database calls share the present limit of 60 lines a minute with slow file calls; what goes over it is counted. Nothing is blocked by the rule for messages.
2. **Under-block:** Opening a database and reading one row by row in a loop stay unseen. A message with the ask at its end still goes out; no program looks at it.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A file call made inside a recorded database call counts once, for the outer one, as with all others. The constitution asks for a closing section with a link for every ask; the new rule names that section and keeps it.
6. **External surfaces:** The local log of slow calls has seven new kinds of line; no query, value or name of a database is written; Messages to every person an agent writes to, as far as their writers follow the rule for the first line.
7. **Multi-machine posture:** each server records its own thread; the rule for messages is a text in the repository.
8. **Rollback cost:** revert the commit, or one member's files. No migration: the present switch of the recorder covers the new lines, and the rule is a text.

## Framework generality

The record of slow calls works inside the server and the rule for messages is a text; both are the same for claude-code, codex-cli and gemini-cli.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The record of slow calls: all 562 cases of 20 files pass (543 unit, 17 integration, 2 end to end), none skipped; without the change exactly the two new ones of 36 cases fail.
- The rule for the first line: two documents change, so there is no failing run without the change; joined with main all 327 cases of the 15 test files that read the design standard pass (300 unit, 21 integration, 6 end to end), none skipped.

## 6b. Operator-surface quality

No new button and no new page.

## 6c. Delight the user

The reason of a freeze can be found, and a reader learns on the first line whether they are needed.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The new lines of the record share its present limit of 60 a minute.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, both runs completed; every point is answered in the member's record: one run for the record of slow calls, three points, one of which changed the release note, one run for the rule on the first line, three points, all about its record, which was changed.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: The record of slow calls names database calls too

Tier 1. Files: src/monitoring/SyncCallRecorder.ts, src/data/awareness/sync-call-recorder.md (the agent's guide), tests/unit/SyncCallRecorder.test.ts, tests/unit/SqliteRegistry-wiring.test.ts (its list of places that open a database), upgrades/next/sql-in-recorder.md (release note).

- **Harm removed.** The server stands still and its own record cannot say why: 54 freezes, 103 seconds, 18 of them explained.
- **Smallest change.** The recorder's present wrapper is put on seven more functions. No new file, setting, route or timer.
- **Left out on purpose.** Changing any database call. Which one is worth it shows only when the record names it. Two things stay unseen: opening a database, which is a constructor and not reached through the prototype, and `iterate`, whose time is spread over the loop of the caller. So an empty record does not clear the databases.

### Review

- **Over-block and under-block.** Nothing is decided or refused here.
- **Behaviour of the calls.** Arguments, `this`, results and errors pass through the wrapper that files and programs already use. A test covers a result, an error and a transaction.
- **Cost.** Measured over 300,000 calls in memory, median of five: a read 232 to 346 ns, a write 573 to 764 ns; over 60,000 calls, preparing a query 1,462 to 1,607 ns. That is 0.1 to 0.2 microseconds for each call. At the start one empty database in memory is opened and closed again: 1.3 ms for the whole installation of the recorder.
- **More lines.** Slow database calls share the limit of 60 lines a minute with slow file calls. What goes over it is counted, as before, and the sum every five minutes holds all of them.
- **Order.** The database module is loaded before files and programs are wrapped. Otherwise, when every call is recorded (threshold 0), loading it alone takes 35 of the first minute's 60 lines, and the call one looks for can be missing. The integration test of the log caught this.
- **Privacy.** A line holds the kind of call, `sql`, the time and the caller's function, file name and line. A test makes sure that no query, table name or value appears.
- **If the database module cannot be loaded.** The fault is counted on every record and the server starts as usual; files and programs are recorded as before.
- **Transactions.** BEGIN and COMMIT are called by the module itself. Its own files are passed over, so the line names who started the transaction.
- **Layer and authority.** See docs/signal-vs-authority.md. This is a signal only.
- **Interactions.** A file call made inside a recorded database call counts once, for the outer one, as with all others.
- **External surfaces.** None but the local log.
- **Multi-machine posture.** Machine-local by design: each server records its own thread.
- **Migration.** None. The present switch `monitoring.syncCallRecorder.enabled` covers this too.
- **Rollback.** Revert the commit.

### Seen before

- **Searched:** the recorder's history and its tests.
- **Found:** three earlier steps of the same kind: programs first, then files and the start of programs, then the caller behind shared helpers.
- **Differs:** none of them covered databases.

### Constitution check

One run on the full text, 112 standards, three findings.

- **Judgment Within Floors (the shared limit of 60 lines a minute).** Measured on the record itself: in five hours the fullest minute held 20 lines, and none was lost. If a flood of database calls ever used the limit up, each line carries the number lost, and the sum every five minutes still names every caller. The limit stays as it is.
- **Verify the State, Not Its Symbol.** Right, and changed: the release note said more than the change can show. It now names what stays unseen.
- **Occam's Razor.** `simplestRobustRoute`: yes. The wrapper, the sums, the limits and the switch exist and are in daily use; seven more functions go through them. A profiler is ruled out on a live server, and marking the many places by hand would miss some.

### Framework generality

The recorder works inside the server, before any session of claude-code, codex-cli or gemini-cli is involved; nothing in this change asks which engine a session runs.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The first line of a message says whether you are needed

- **Harm:** the design standard told writers to put the action last. On 25 December 2026 a long status message followed that order: only its very last line said that no action was needed, so the owner had to read all of it to learn that.
- **Smallest change:** rule DS-WORDS-6 now asks for what happened and what to do, or that nothing is needed, on the first line. Rule 8 of the older UX standard, from which it came, and its examples say the same now.
- **Left out on purpose:** no automatic check is added, and no other rule is touched. The agent instructions still name the action as the last point, and the fixed notices in src/messaging/userNotices.ts keep their present wording, which the examples no longer show; both are left out and tracked as two follow-ups, S1294 (instructions) and S1293 (notices). Both are decided on 2 January 2027, when the effect of this rule has been looked at.

### Summary of the change

DS-WORDS-6 in docs/DESIGN-STANDARD.md: rule, reason, examples and review question name the first visible line; one changelog row. Id, title, surfaces and source stay. Rule 8 of the UX standard: order of the three points, six examples, the test and the wording audit.

### Decision-point inventory

None added. It stays a review check.

### 1. Over-block

None. Nothing is blocked.

### 2. Under-block

A message with the ask at its end still goes out; no program looks at it.

### 3. Level-of-abstraction fit

Simplest sound route: one rule and the text it came from are corrected, and nothing is added beside them. A program that judges the first line was left out, because whether a line names the right ask is a matter of meaning. Correcting only the design standard would have been smaller, but then two texts would have contradicted each other. The agent instructions are the text that writers read most; until they are changed too, the effect of this rule stays small.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. It is a written rule for every surface.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The constitution clause "Every ask carries its links" asks for a closing section; the new text names that section and keeps it.

### 6. External surfaces

Messages to every person an agent writes to, the owner and the members of a team alike, as far as their writers follow the rule. The ask on the first line is the one for the person who receives the message. No screen changes.

### 7. Multi-machine posture

A text in the repository. Nothing on any machine changes.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

The standard no longer tells writers to put the action last. One message on 25 December 2026. The parser of the standard reads 73 rules before and after, without an error, and only DS-WORDS-6 differs.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. It adds no loop and no new entry in any file.

### Evidence pointers

The 15 existing test files that read the design standard or its helpers, among them tests/unit/design-standard-parser.test.ts and tests/unit/design-feedback-history.test.ts. One message on 25 December 2026. The parser of the standard reads 73 rules before and after, without an error, and only DS-WORDS-6 differs.

### Seen before

- **Searched:** the design standard, the constitution, the UX standard, the agent instructions and the code and tests that read the design standard.
- **Found:** the constitution asks for a closing section with a link for every ask. The UX standard, from which this rule came, listed the action third.
- **Differs:** the first line now names the ask, and the closing section with its links stays, so both can be followed.

### Constitution check

One completed run, 112 standards, three possible points. All three were right about the record, which was changed; the words of the rule stay.

- **What is left out must be tracked.** The agent instructions and the fixed notices keep the old order. The record now names the two follow-ups, S1294 and S1293, and the date on which both are decided, 2 January 2027.
- **Why is this the simplest sound route?** The record had only an assertion. It now says what a smaller and a larger change would have meant, and says openly that writers still receive the old order from the agent instructions.
- **Does it serve a team?** The rule says "a person" and holds for everybody an agent writes to. The record spoke only of the owner; it now names the members of a team too.

### Second-pass review

**Reviewer:** Design Standards, a session that did not write the change. It asked for the rule, gave its wording and read the whole difference of both documents. No Security Stalls reads the package before it is accepted.

**Verdict:** PASS on the words, on 25 December 2026, by reading.

1. The first draft said "once each" and kept a closing list of asks, which contradicts itself. The wording of the reviewer replaced it.
2. The older UX standard taught the old order in its examples too. All six examples, the test sentence and the wording audit were changed with it.
3. No numbered feedback record is needed; the dated changelog line is enough.

Tier 1. Runtime file: none; only docs/DESIGN-STANDARD.md and docs/UX-AND-AGENT-AGENCY-STANDARD.md change. Test file: The 15 existing test files that read the design standard or its helpers, among them tests/unit/design-standard-parser.test.ts and tests/unit/design-feedback-history.test.ts.

- **Harm removed.** The design standard told writers to put the action last. On 25 December 2026 a long status message followed that order: only its very last line said that no action was needed, so the owner had to read all of it to learn that.
- **Smallest change.** Rule DS-WORDS-6 now asks for what happened and what to do, or that nothing is needed, on the first line. Rule 8 of the older UX standard, from which it came, and its examples say the same now.
- **Left out on purpose.** No automatic check is added, and no other rule is touched. The agent instructions still name the action as the last point, and the fixed notices in src/messaging/userNotices.ts keep their present wording, which the examples no longer show; both are left out and tracked as two follow-ups, S1294 (instructions) and S1293 (notices). Both are decided on 2 January 2027, when the effect of this rule has been looked at.
- **Over-block and under-block.** Nothing is blocked. A message with the ask at its end still goes out; no program looks at it.
- **Failure.** If a writer does not follow the rule, nothing is blocked; a reader has to notice it.
- **Does the server wait?** No. Only two documents change.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A text in the repository. Nothing on any machine changes.
- **External surfaces.** Messages to every person an agent writes to, the owner and the members of a team alike, as far as their writers follow the rule. The ask on the first line is the one for the person who receives the message. No screen changes.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the design standard, the constitution, the UX standard, the agent instructions and the code and tests that read the design standard.
- **Found:** the constitution asks for a closing section with a link for every ask. The UX standard, from which this rule came, listed the action third.
- **Differs:** the first line now names the ask, and the closing section with its links stays, so both can be followed.

### Constitution check

One completed run, 112 standards, three possible points. All three were right about the record, which was changed; the words of the rule stay.

- **What is left out must be tracked.** The agent instructions and the fixed notices keep the old order. The record now names the two follow-ups, S1294 and S1293, and the date on which both are decided, 2 January 2027.
- **Why is this the simplest sound route?** The record had only an assertion. It now says what a smaller and a larger change would have meant, and says openly that writers still receive the old order from the agent instructions.
- **Does it serve a team?** The rule says "a person" and holds for everybody an agent writes to. The record spoke only of the owner; it now names the members of a team too.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli. It is a written rule for every surface.
