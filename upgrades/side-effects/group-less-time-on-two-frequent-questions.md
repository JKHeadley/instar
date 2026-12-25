# Side-Effects Review — Group: the server spends less time on two frequent questions

**Version / slug:** `group-less-time-on-two-frequent-questions`

**Change class:** correction — corrects: observed: before each delivered message the server asked the terminal program twice in a row, and the second answer contained the first; on 25 December 2026 this question alone was among the five largest entries in the list of calls that hold the server, over one hour; seven stops of the server of 1.0 to 2.7 seconds on 25 December 2026, each with GET /metrics/features as the longest piece of work; two of its four queries read all kept records to answer for a short time — surface: the time the server has to answer while sessions send each other messages and the time the server has to answer while the Costs page is open

1. **Harm, one per member:** (1) Before each delivered message the server asked the terminal program twice in a row: is the session alive, and which program runs there. The second answer contains the first. Over one hour on 25 December 2026 this question alone was among the five largest entries in the list of calls that hold the server. (2) The Costs page asks for the figures of the background checks every thirty seconds while it is open. Two of the four queries behind it read every kept record, also for one day, and the server could do nothing else meanwhile. On 25 December 2026 seven stops of 1.0 to 2.7 seconds had this request as their longest piece of work.
2. **Smallest change:** (1) The server asks first which program runs in the session. When that is an agent program, it leaves out the question whether the session is alive. (2) The query for the durations and the one for the kinds of error now search by time and read only the records of the chosen window.
3. **Left out:** (1) typing the text and pressing Enter stay two calls, because in one call the Enter could be taken as part of the text; there is no cache and no new setting. (2) the two other queries (the totals and the split by model), the answer itself, the page and how often it asks.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| The question whether a session is alive is left out only when the name of a running agent program has just answered it | group-less-time-on-two-frequent-questions.md | upgrades/side-effects/less-time-on-two-frequent-questions.eli16.md |
| Two of the four questions behind the Costs page read only the records of the chosen time | group-less-time-on-two-frequent-questions.md | upgrades/side-effects/less-time-on-two-frequent-questions.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen or measured on a running server or in a report, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** nothing new is refused.
2. **Under-block:** A shell, an unknown program and a pane whose program has ended still get the full check. For a window that holds nearly all records the search by time brings little; at thirty days it was still faster than before for both queries.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The retry of a delivery asks the same first question; a dead pane now answers "unknown" there, which is no safe program, so nothing is typed into it. The same records are counted and the order of the durations inside a check stays the same. The two other queries take as long as before, so the stop gets shorter and does not go away.
6. **External surfaces:** none; none.
7. **Multi-machine posture:** machine-local by design, as in the members' records.
8. **Rollback cost:** revert the commit, or one member's files. No migration.

## Framework generality

The list of agent programs is the existing one for every framework (claude-code, codex-cli, gemini-cli and the others), read from the one registry; no framework gets a rule of its own. The figures of the background checks do not depend on the program that runs in a session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The delivery of a message: without the change 8 of 10 cases of the test file pass and exactly the two planned ones fail; with it 908 cases pass (394 unit, 389 integration, 125 end to end), none fails, and one case that is switched off on main is skipped.
- The figures of the background checks: without the change 3 of 4 cases of the test file pass and exactly the planned one fails; with it all 550 cases of the 50 named files pass (340 unit, 170 integration, 40 end to end), none skipped.

## 6b. Operator-surface quality

No new text or button.

## 6c. Delight the user

The server answers more evenly.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. Both questions are asked as often as before.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-25).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 25 December 2026, two runs, both completed; every point is answered in the member's record: one for the delivery of a message, one for the figures of the background checks.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Delivering a message to a session takes one question less

Tier 1. The files belong to message delivery, so a second reader looks at them before it lands. Files: src/messaging/MessageDelivery.ts, src/messaging/messageDeliveryTmuxOps.ts, tests/unit/message-delivery-tmux-ops-wiring.test.ts, upgrades/next/one-question-per-delivered-message.md (release note).

- **Harm removed.** One blocking program start per delivered message.
- **Smallest change.** The program is asked for first. When it is an agent program, the alive question is left out.
- **Left out on purpose.** Typing the text and pressing Enter stay two calls: in one call the Enter could reach the program together with the text and be taken as part of it. No cache, no new setting.

### Review

- **Over-block.** Nothing is refused that was accepted before. A shell, an unknown program and an unreadable pane get the full check, as today.
- **Under-block.** A pane whose program has ended can keep the old name. The question therefore answers "unknown" for a dead pane, and the full check decides.
- **The session ends between the question and the typing.** Possible before and after; the gap is now one question shorter. The generation check directly before the typing is unchanged.
- **Which pane.** The program question reads the first pane of the session, as before. The sessions have one pane.
- **The retry manager.** It asks the program question on its own path. A dead pane is now "unknown" there, which is not a safe program, so nothing is typed into it.
- **Other senders.** An implementation that does not know the new optional question keeps today's behaviour.
- **Layer and authority.** See docs/signal-vs-authority.md. No new authority and no new rule: the list of agent programs is the existing one.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: a message is typed on the machine that holds the session.
- **Migration.** None.
- **Rollback.** Revert the commit. Nothing is stored.
- **Test runs.** Without the change 8 of 10 cases of the test file pass and exactly the two planned ones fail. With it, joined with main: 394 unit, 389 integration and 125 end to end cases pass, none fails. One case is skipped, "repeated spawn request from same agent is cooldown-blocked"; it is switched off on main already. The cases with "bash" and "unknown" are green without the change too; they guard the full check.

### Seen before

- **Searched:** the callers of the two questions and earlier changes to message delivery.
- **Found:** an earlier change took a third question, the reading of the screen, out of the same path.
- **Differs:** this takes out a question whose answer another one already contains.

### Constitution check

One run on the full text, 112 standards, one finding.

- **Rule 26: Verify the State, Not Its Symbol.** It asks whether a program's name proves that the session is alive. The name is not a stored label: the terminal program reads it at that moment from the process that runs in the pane, together with whether the pane is dead. The full check that is left out in this case uses exactly these two readings and answers "alive" for the same names. So the same state is verified once instead of twice.

### Framework generality

The list of agent programs is the existing one for every framework (claude-code, codex-cli, gemini-cli and the others), read from the one registry; no framework gets a rule of its own.

### Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.

## Member: The figures of the background checks are read by time

- **Harm:** the Costs page asks for the figures of the background checks every thirty seconds while it is open. Two of the four queries behind it read every kept record, also for one day, and the server could do nothing else meanwhile.
- **Smallest change:** two queries, the one for the durations and the one for the kinds of error, now search by time and read only the records of the chosen window.
- **Left out on purpose:** the two other queries (the totals and the split by model), the answer itself, the page, how often it asks, what is recorded and how long it is kept.

### Summary of the change

A unary plus on feature in ORDER BY of the latency query and in GROUP BY of the error query keeps SQLite from choosing the feature index, as reliability() already does. Tier 1.

### Decision-point inventory

None. No decision changes.

### 1. Over-block

None. Nothing is refused.

### 2. Under-block

None. The same records are counted.

### 3. Level-of-abstraction fit

Simplest sound route: the two queries themselves.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.

### 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The other queries of the ledger and the earlier change for the reliability figures stay as they are.

### 6. External surfaces

None.

### 7. Multi-machine posture

Each machine reads its own records, as before.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

A question about a day reads a day. Measured read-only on one installation on 25 December 2026, middle of three runs, before and after. Kinds of error: 65 to 7 ms for a day, 234 to 32 ms for a week, 616 to 115 ms for thirty days. Durations: 69 to 18, 207 to 171 and 642 to 549 ms. The two other queries take as long as before, so the stop gets shorter and does not go away.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing new is stored.

### Evidence pointers

tests/unit/FeatureMetricsLedger-reliabilityPlan.test.ts. Measured read-only on one installation on 25 December 2026, middle of three runs, before and after. Kinds of error: 65 to 7 ms for a day, 234 to 32 ms for a week, 616 to 115 ms for thirty days. Durations: 69 to 18, 207 to 171 and 642 to 549 ms. The two other queries take as long as before, so the stop gets shorter and does not go away.

### Seen before

- **Searched:** the four queries of the summary, every caller of it, the reports and the log of the last seven days, what landed on this file, and open changes.
- **Found:** an earlier change made the same correction for the reliability figures of the same table, in the same way.
- **Differs:** that change did not touch the summary. The same step for the totals was measured too and made longer windows slower, so it is not taken.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the page's refresh every thirty seconds a fixed limit without a reason?** This change does not set it. The page has refreshed at that pace before and does so afterwards; the record names it only to say how often the two queries run. The change makes each of these runs cheaper and refuses nobody anything. Whether another pace would serve people better is a question about the page and not about the two queries.

### Second-pass review

**Reviewer:** Increasing Throughput. It wrote the order after the builder had measured and proposed this step, so this is not an independent reading. Ladder Operations reads the change independently.

**Verdict:** PASS on the code, on 25 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. A plus before a column changes no value. It only tells the database not to use the register by check for sorting or grouping, so it takes the one by time.
2. The order of the durations inside a check stays ascending, and that is what the percentiles need. The order of the checks among each other is not used.
3. The same kinds of error are counted. The builder compared both answers on kept records in both directions and found no difference.
4. The case about the plan takes the two statements from the running summary and not from a copy, so it notices when somebody changes them.
5. The saving is a part of the stop. The record says so and promises no more.

Tier 1. Runtime file: src/monitoring/FeatureMetricsLedger.ts. Test file: tests/unit/FeatureMetricsLedger-reliabilityPlan.test.ts.

- **Harm removed.** The Costs page asks for the figures of the background checks every thirty seconds while it is open. Two of the four queries behind it read every kept record, also for one day, and the server could do nothing else meanwhile.
- **Smallest change.** Two queries, the one for the durations and the one for the kinds of error, now search by time and read only the records of the chosen window.
- **Left out on purpose.** The two other queries (the totals and the split by model), the answer itself, the page, how often it asks, what is recorded and how long it is kept.
- **Over-block and under-block.** For a window that holds nearly all records the search by date brings little. At thirty days it was still faster than before for both queries.
- **Failure.** As before: a failed read of the kinds of error leaves that part empty, any other error is answered as an error.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own records, as before.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

### Seen before

- **Searched:** the four queries of the summary, every caller of it, the reports and the log of the last seven days, what landed on this file, and open changes.
- **Found:** an earlier change made the same correction for the reliability figures of the same table, in the same way.
- **Differs:** that change did not touch the summary. The same step for the totals was measured too and made longer windows slower, so it is not taken.

### Constitution check

One completed run, 112 standards, one possible point, answered here; the code stays.

- **Is the page's refresh every thirty seconds a fixed limit without a reason?** This change does not set it. The page has refreshed at that pace before and does so afterwards; the record names it only to say how often the two queries run. The change makes each of these runs cheaper and refuses nobody anything. Whether another pace would serve people better is a question about the page and not about the two queries.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli.
