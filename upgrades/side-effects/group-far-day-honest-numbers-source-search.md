# Side-Effects Review — Group: far days ask for a reason, honest failure numbers, source search on all computers

**Version / slug:** `group-far-day-honest-numbers-source-search`

**Change class:** correction — corrects: observed: between 26 and 28 December 2026 many orders between sessions got a day more than 24 hours ahead, two features were held back because their failure number counted work that had gone as intended, and all 39 test questions of the new source search were answered by one computer only — surface: the answer an agent reads when it gives an order or records a promise, the failure numbers of phone routes and of the watch over degraded parts, and the search for the original of a statement

1. **Harm, one per member:** (1) Work of hours gets a day that is days away, and nothing asks why. The person waits for a day that no real wait stands behind. (2) A feature goes forward only when its record shows few failures. Two features counted their own proper work as failures, so both could not advance, and a real failure was hard to see among the others. (3) A statement whose original stands only on another computer is not found, so a true credit can look unfounded.
2. **Smallest change:** (1) The answer that first records such a day carries one more line, which asks for an earlier day or for the reason. LIVE: on with the installation. (2) Two rows of the record get another kind, each only where it is proven: a refused second copy of a request from one of the apps, and a lasting fault while notices to the owner are switched off. LIVE: on with the installation. (3) The list of permitted questions learns the new fields, each with its form, and rewordings get numbered names, because the list refuses a name that comes twice. LIVE: on with the installation.
3. **Left out:** (1) Refusing or changing a day, a new field for the reason, reading the text for a reason, a message to anybody, and a count. (2) Who is refused, what is raised, every limit and every setting. A second copy from a browser, a lasting fault while notices are on, a wrong clock and every unclear refusal stay failures. Old rows are not rewritten. (3) A wider list, a second try without the signature, and any change of what another computer may show.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| An agent that plans work for a far day is asked what it waits for | group-far-day-honest-numbers-source-search.md | upgrades/side-effects/far-day-honest-numbers-source-search.eli16.md |
| Two features no longer count their own proper work as failures, so real failures can be seen | group-far-day-honest-numbers-source-search.md | upgrades/side-effects/far-day-honest-numbers-source-search.eli16.md |
| The search for who said something asks all your computers again and says when it could not | group-far-day-honest-numbers-source-search.md | upgrades/side-effects/far-day-honest-numbers-source-search.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** one asks an agent what a far day waits for, one keeps proper work out of two failure numbers, and one lets the search for the original of a statement ask every computer again, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the far day a revert does. For the two failure numbers a revert does. For the source search a revert does.

## Side-effects questions

1. **Over-block:** An order whose text already gives the reason gets the line too; the line says that nothing is needed then. A browser that repeats a request by mistake still counts as a failure, because it can sign two real requests in the same millisecond. A rewording that would make the question too long is left out, so another computer may search with fewer of them.
2. **Under-block:** Nothing is refused, so an agent can keep a far day without a reason. While notices are off, a lasting fault is written as held, and nothing beyond the record tells of it, as before. A computer that is switched off still cannot be asked; the answer now says so.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** None is added; the line is a hint. None is added; who is refused stays the same. The list of permitted questions learns fields of one existing question; no new right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. A day that cannot be read counts as no day, and the answer is the one of before. The review that moves features forward reads these rows; numbers from before the installation cannot be compared with those from after. A computer with an older version does not know the new fields and counts as one that could not be asked, until it is updated.
6. **External surfaces:** The answers to an order, a letter with an order and a promise can carry one more field, farDay; The internal review of features shows two smaller failure numbers; The question between two computers of the same agent can carry a time, a mark for automatic use and up to five rewordings.
7. **Multi-machine posture:** The computer that takes the request adds the line; nothing is stored or sent on. Each computer writes its own rows, as before. Every computer of the agent is asked again, with the signed question it already accepts.
8. **Rollback cost:** revert the commit, or one member's files. Nothing is stored, so nothing is left over. The old kinds come back; no stored thing changes its form. The search asks only one computer again; nothing is stored.

## Framework generality

The routes answer the sessions of every engine in the same way. The record is written by the server and is the same for every engine. The search answers the sessions of every engine in the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- The far day, on 28 December 2026: exactly the four planned cases fail without the change, and all pass with it.
- The two failure numbers, on 28 December 2026: exactly the two planned cases fail without the change, and all pass with it.
- The source search, on 28 December 2026: exactly the seven planned cases fail without the change, and all pass with it.

## 6b. Operator-surface quality

No page changes. No page changes. No page changes.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The line comes once, when the day is first given, never on a move. Nothing repeats; the same rows are written as often as before. One question to each computer for each search, as designed.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26 or 2026-12-27).
- **Found:** see each member's section.
- **Differs:** A written rule about realistic days exists; nothing brought it up when a day is chosen. The kind held existed for a request over its limit and was not used for these two. The search and the list existed; the search sent fields the list did not know.

## Constitution check

Checked for each change between 26 and 28 December 2026 (one run for the far day; one run for the two failure numbers; one run for the source search), every run completed; every point is answered in the member's record: One completed run for the far day on 28 December 2026 with three possible points, all are taken into the way the result is judged, One completed run for the two failure numbers on 28 December 2026 with two possible points, both are answered in its record, One completed run for the source search on 28 December 2026 with two possible points, one is answered and one is taken into the text.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A day more than 24 hours ahead asks what the work waits for

- **Harm:** Work of hours gets a day that is days away, and nothing asks why. The person waits for a day that no real wait stands behind.
- **Smallest change:** the answer that first records such a day carries one more line. It asks for an earlier day, or for the reason in the text. This is the simplest way that holds: a written rule about realistic days exists already and nothing brings it up at the moment when a day is chosen.
- **Left out on purpose:** refusing or changing a day, a new field for the reason, reading the text for a reason, a message to anybody, and a count.

### Summary of the change

farDay() in orderModel.ts compares the first of the given days with now. The routes that first record an order or a promise add its line to their answer.

### Decision-point inventory

None that decides anything. A comparison of two times chooses whether a sentence is shown.

### 1. Over-block

Nothing is refused. The line also comes where the reason is already given in the text of an order.

### 2. Under-block

A promise whose day is moved later gets no line: the same route also moves the regular updates of a promise, and the line would come again and again. A next update within a day hides a far last day, on purpose.

### 3. Level-of-abstraction fit

Simplest sound route: the answer of the route, because that is where the agent is when it has just chosen the day.

### Framework generality

No framework difference. The routes answer sessions of claude-code, codex-cli, gemini-cli and every other framework in the same way.

### 4. Signal and authority

None is added. The line is a hint to the agent that asked. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part.

### 5. Interactions

A letter to the session that owes the work is unchanged. The line about a missing time and this one do not come together for the same promise: one needs a day, the other its absence.

### 6. External surfaces

The answers of POST /orders, POST /messages/send and POST /commitments can carry one more field, farDay. The other fields stay the same.

### 7. Multi-machine posture

The computer that takes the request adds the line to its own answer. Nothing is stored or sent to another computer, and one that does not know the line yet answers as before.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The question is asked when the day is chosen. Whether it helps is read after one week, by hand and by count; that look is registered as a dated promise. Read from the order records of three days: many orders got a day more than 24 hours ahead. Most of those delivered were small requests, answered within ten minutes; nearly all of the others were done within a day, half of them within 2.3 hours. Open orders are not in this reading, so it does not show how much work really waited. It shows that the day given is seldom the day needed. One week after the installation the same reading is made again: how many days are far, how many were moved forward. A session also reads twenty of the orders that got the line, chosen at random, and says for each whether a real wait stood behind the day. Both together decide whether the line stays, is worded better or goes.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/integration/orders-routes.test.ts, tests/unit/commitment-routes.test.ts, tests/e2e/orders-come-back-alive.test.ts. Read from the order records of three days: many orders got a day more than 24 hours ahead. Most of those delivered were small requests, answered within ten minutes; nearly all of the others were done within a day, half of them within 2.3 hours. Open orders are not in this reading, so it does not show how much work really waited. It shows that the day given is seldom the day needed. One week after the installation the same reading is made again: how many days are far, how many were moved forward. A session also reads twenty of the orders that got the line, chosen at random, and says for each whether a real wait stood behind the day. Both together decide whether the line stays, is worded better or goes.

### Seen before

- **Searched:** the routes that record orders and promises, the written rule about realistic days, and earlier changes with the same aim.
- **Found:** the rule stands in the instructions of every agent as text. No program looks at a day. The answer to a promise already carries a similar line when its words name a time but no time was recorded; this one works in the same way.
- **Differs:** that line asks for a missing day, this one for the reason of a far one.

### Constitution check

One completed run on 28 December 2026, 113 standards, three possible points. All three are about how the result is judged after one week, and all three were right; the text was changed. The code stays.

- **May a fixed number take the line out again?** No longer. The first text said that the line goes if no day was moved forward. Now the count and a reading of twenty orders decide together.
- **Does the number of days moved forward show that days became more realistic?** Not by itself: a far day with a good reason is right. So somebody reads for twenty orders with the line whether a real wait stood behind the day.
- **Who makes sure that the look after one week happens?** It is registered as a promise with a date, which comes back until it is closed.

### Second-pass review

**Reviewer:** Claude Builder One, a session that did not write the change, read the full difference on 28 December 2026.

**Verdict:** PASS on the code

1. The first day counts. A repeated order is safe, because the day first given is read and not a later one.
2. A moved order needs a reason, so it gets no line. A promise that is moved later gets none either; this is a known gap and named.
3. For an order whose text already gives the reason the line still comes. It says itself that nothing is needed then.
4. The answers only gain a field. No program in the source or the scripts compares the whole answer.

Tier 1. Runtime file: src/orders/orderModel.ts, src/server/orderRoutes.ts, src/server/routes.ts. Test file: tests/integration/orders-routes.test.ts, tests/unit/commitment-routes.test.ts, tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** Work of hours gets a day that is days away, and nothing asks why. The person waits for a day that no real wait stands behind.
- **Smallest change.** The answer that first records such a day carries one more line. It asks for an earlier day, or for the reason in the text. This is the simplest way that holds: a written rule about realistic days exists already and nothing brings it up at the moment when a day is chosen.
- **Left out on purpose.** Refusing or changing a day, a new field for the reason, reading the text for a reason, a message to anybody, and a count.
- **Over-block and under-block.** Nothing is refused. An order whose text already gives the reason, or whose day a person has set, gets the line too, because the server does not read the text. The line says that nothing is needed then.
- **Failure.** A day that cannot be read counts as no day: no line, and the answer is the one of before.
- **Does the server wait?** No. Two dates are compared; nothing is read or called.
- **Layer and authority.** None is added. The line is a hint to the agent that asked. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The computer that takes the request adds the line to its own answer. Nothing is stored or sent to another computer, and one that does not know the line yet answers as before.
- **External surfaces.** The answers of POST /orders, POST /messages/send and POST /commitments can carry one more field, farDay. The other fields stay the same.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation

### Seen before

- **Searched:** the routes that record orders and promises, the written rule about realistic days, and earlier changes with the same aim.
- **Found:** the rule stands in the instructions of every agent as text. No program looks at a day. The answer to a promise already carries a similar line when its words name a time but no time was recorded; this one works in the same way.
- **Differs:** that line asks for a missing day, this one for the reason of a far one.

### Constitution check

One completed run on 28 December 2026, 113 standards, three possible points. All three are about how the result is judged after one week, and all three were right; the text was changed. The code stays.

- **May a fixed number take the line out again?** No longer. The first text said that the line goes if no day was moved forward. Now the count and a reading of twenty orders decide together.
- **Does the number of days moved forward show that days became more realistic?** Not by itself: a far day with a good reason is right. So somebody reads for twenty orders with the line whether a real wait stood behind the day.
- **Who makes sure that the look after one week happens?** It is registered as a promise with a date, which comes back until it is closed.

### Framework generality

No framework difference. The routes answer sessions of claude-code, codex-cli, gemini-cli and every other framework in the same way.

## Member: Two features no longer count their own proper work as failures

- **Harm:** A feature goes forward only when its record shows few failures. Two features counted their own proper work as failures. The phone routes counted it when they turned away a second copy of a request that had already been accepted. The watch over degraded parts counted every lasting fault it wrote down, although writing it down is its task and nothing else was wanted. So both could not advance, and a real failure was hard to see among the others.
- **Smallest change:** Two rows of the record get another kind, each only where it is proven. A refused second copy of a request from one of the apps is written as held. A lasting fault is written as held while notices to the owner are switched off, because then the record is the whole task.
- **Left out on purpose:** Who is refused, what is raised, every limit and every setting stay as they are. These stay failures: a second copy from a browser, because a browser can sign two real requests in the same millisecond; a lasting fault while notices are switched on, because the sender only puts the notice in a queue and nobody knows there whether it went out; a refusal for a wrong clock; every refusal whose cause is unclear; and a request on an own address that did not arrive over the secure connection. Old rows are not rewritten. The numbers change their meaning on the day of the installation: rows from before cannot be compared with rows from after. No feature is moved forward by this change.

### Summary of the change

Two kinds in the record are put right, each only where the outcome is proven.

### Decision-point inventory

How is it known that a second copy from an app is only a copy? The check gives this answer only after the signature was found valid and the same request had been accepted before, and the apps never use one time twice. A network that sends a request again after its answer was lost is refused as a second copy too: the protection worked, but the person saw no answer. Why does a browser count differently? It signs with the plain clock, so two real requests in the same millisecond look alike. Can one kind hide the other? No: an app and a browser on the same address have a minute of their own.

### 1. Over-block

None. Nothing is refused that was not refused before.

### 2. Under-block

A second copy that a faulty app sends again and again is no longer seen as a failure. Its rows stay in the record, with the number of copies they stand for. A repeat after a lost answer is not told apart from an ordinary copy.

### 3. Level-of-abstraction fit

Simplest sound route: The kind is chosen where the row is written, by the code that knows the reason.

### Framework generality

The same for every framework: both records belong to the server, not to a session.

### 4. Signal and authority

None is added. The record is read by the review of features, which decides as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No judgment is made. No model call is added.

### 5. Interactions

The record writes one row a minute for the same cause. The kind is now part of that cause, so a held row cannot swallow a failure in the same minute.

### 6. External surfaces

No page and no message to a person is changed.

### 7. Multi-machine posture

Each machine writes its own record, as before. A row keeps its form, so machines with an older version read it without a change.

### 8. Rollback cost

Reverting brings back the old kinds. No stored thing changes its form.

### Conclusion

Proper work is written as proper work, and everything unclear stays a failure. To be looked at after the installation: that new rows carry the new kinds, and that a refusal for a wrong clock is still a failure; reading only.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. Nothing repeats and nothing starts by itself. No new row is added for the watch.

### Evidence pointers

tests/unit/degradation-never-silent.test.ts, tests/e2e/mobile-multi-route-alive.test.ts. To be looked at after the installation: that new rows carry the new kinds, and that a refusal for a wrong clock is still a failure; reading only.

### Seen before

- **Searched:** every place that writes a row for these two features, what the check of a signature can answer, and the tests that name the old kinds.
- **Found:** on 28 December 2026, a refusal for too many requests was already written as held; the second copy now joins it. No test expected the old kinds.
- **Reused:** the existing kinds and the existing record. Nothing new is stored elsewhere.

### Constitution check

One completed run on 28 December 2026, 113 standards, two possible points, both answered here; the code stays.

- **Can old and new rows be told apart?** Yes. Every row carries the version of the program that wrote it and the machine it was written on, so the day of the change can be read for each machine. A mix of old and new rows can only make the number look worse than it is, never better: old rows keep counting as failures until they leave the window. Right about the point behind it: a lower number after this change is no improvement of the feature, and this record and the release text say so.
- **Is a check put off until later?** No check of the behaviour is. The new kinds, the refusal for a wrong clock and the unclear signature are driven through the real server before the landing. What remains is to read the first real rows after the installation. A tracked promise of the builder stays open until that is done.

### Second-pass review

**Reviewer:** Ladder Operations, which did not write the change. The builder is the maturation build session.

**Verdict:** PASS on the code, on 28 December 2026, for the second version, by reading. The condition is that the two short runs come in as planned; the runs are named in this record.

1. The first version was not passed. It called a lasting fault work as intended although the server only queues the notice, and it called every second copy harmless although a browser can sign two real requests in the same millisecond.
2. In the second version a lasting fault is held only while notices are switched off, where the code returns before any sender is asked. With notices on it stays a failure.
3. A second copy is held only for the apps. From a browser it stays a failure.
4. The kind is part of the key that limits the record to one row a minute, so a held row cannot hide a failure.
5. Who is refused and what is raised did not change.

**Where the tests run (written by the builder):** the list of tests was longer than one package may carry. Fifteen test files, of which thirteen import the phone routes and two check the console's side in the browser, therefore run in the short runs before the seal and again in the joined run, and are not on the package's own list. None of them is dropped, and none of them reads the record in which the two rows changed.

Tier 1. Runtime file: src/server/mobilePairingRoutes.ts, src/monitoring/DegradationReporter.ts. Test file: tests/unit/degradation-never-silent.test.ts, tests/e2e/mobile-multi-route-alive.test.ts.

- **Harm removed.** A feature goes forward only when its record shows few failures. Two features counted their own proper work as failures. The phone routes counted it when they turned away a second copy of a request that had already been accepted. The watch over degraded parts counted every lasting fault it wrote down, although writing it down is its task and nothing else was wanted. So both could not advance, and a real failure was hard to see among the others.
- **Smallest change.** Two rows of the record get another kind, each only where it is proven. A refused second copy of a request from one of the apps is written as held. A lasting fault is written as held while notices to the owner are switched off, because then the record is the whole task.
- **Left out on purpose.** Who is refused, what is raised, every limit and every setting stay as they are. These stay failures: a second copy from a browser, because a browser can sign two real requests in the same millisecond; a lasting fault while notices are switched on, because the sender only puts the notice in a queue and nobody knows there whether it went out; a refusal for a wrong clock; every refusal whose cause is unclear; and a request on an own address that did not arrive over the secure connection. Old rows are not rewritten. The numbers change their meaning on the day of the installation: rows from before cannot be compared with rows from after. No feature is moved forward by this change.
- **Over-block and under-block.** The failure numbers of both features can fall on the day of the installation, without anything having become better. No zero is promised for the phone routes: the old rows do not say whether an app or a browser sent the second copy, and a copy from a browser stays a failure.
- **Failure.** If a row cannot be written, the feature goes on as before; a missing row counts as one sample fewer.
- **Does the server wait?** None. No question and no waiting time is added.
- **Layer and authority.** None is added. The record is read by the review of features, which decides as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine writes its own record, as before. A row keeps its form, so machines with an older version read it without a change.
- **External surfaces.** No page and no message to a person is changed.
- **Rollback.** Reverting brings back the old kinds. No stored thing changes its form.
- LIVE: on with the installation

### Seen before

- **Searched:** every place that writes a row for these two features, what the check of a signature can answer, and the tests that name the old kinds.
- **Found:** on 28 December 2026, a refusal for too many requests was already written as held; the second copy now joins it. No test expected the old kinds.
- **Reused:** the existing kinds and the existing record. Nothing new is stored elsewhere.

### Constitution check

One completed run on 28 December 2026, 113 standards, two possible points, both answered here; the code stays.

- **Can old and new rows be told apart?** Yes. Every row carries the version of the program that wrote it and the machine it was written on, so the day of the change can be read for each machine. A mix of old and new rows can only make the number look worse than it is, never better: old rows keep counting as failures until they leave the window. Right about the point behind it: a lower number after this change is no improvement of the feature, and this record and the release text say so.
- **Is a check put off until later?** No check of the behaviour is. The new kinds, the refusal for a wrong clock and the unclear signature are driven through the real server before the landing. What remains is to read the first real rows after the installation. A tracked promise of the builder stays open until that is done.

### Framework generality

The same for every framework: both records belong to the server, not to a session.

## Member: The search for the original of a statement asks all your computers again

- **Harm:** A statement whose original stands only on another computer is not found, so a true credit can look unfounded. The new search sent fields that the list of permitted questions did not know, and the asking computer refused its own question.
- **Smallest change:** the list learns the new fields, each with its form. This is the simplest way that holds: the list is what both sides check. Rewordings get numbered names, because the list refuses a name that comes twice.
- **Left out on purpose:** a wider list, a second try without the signature, and any change of what another computer may show.

### Summary of the change

poolRouteGet.ts permits before, automatic and phrase0 to phrase4 for the source search. The runtime sends them in one line each and within the length limit. A computer without a token still takes the signed way.

### Decision-point inventory

None new. The list decides by fixed forms, as before.

### 1. Over-block

A computer with the older version refuses the new question until it is updated. It is then named as not asked.

### 2. Under-block

None new. A repeated field, an unknown field and a question that would ask on are refused as before.

### 3. Level-of-abstraction fit

Simplest sound route: the list, because both sides check it, and the test that now goes through it.

### Framework generality

No framework difference. The server asks the other computers, whichever framework a session runs on.

### 4. Signal and authority

None is added. The other computer shows what it showed before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

No model takes part in what changes here.

### 5. Interactions

The automatic check of credits asks in the same way and reaches the other computers again. The list is also used by other reads; their entries are unchanged.

### 6. External surfaces

GET /attribution/find: a search without a result carries one more warning. Between computers the field for rewordings is now phrase0 to phrase4.

### 7. Multi-machine posture

This is the repair: the question goes to every computer again. An older computer that does not know the new fields refuses, is named as not asked, and is not asked a second time without the signature.

### 8. Rollback cost

Revert the commit. Nothing is stored.

### Conclusion

The tests show that the question passes the list on both sides and that an empty answer no longer looks like a no. That real computers answer is looked at right after the installation, with the same questions as on 28 December; until then it is not claimed. On 28 December 2026, 39 of 39 questions reached no other computer. The same question sent by hand to one of them was answered in 0.4 seconds. Right after the installation the same questions are asked again and the answering computers are counted.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer, start or repeat is added.

### Evidence pointers

tests/unit/pool-route-get.test.ts, tests/unit/attribution/peerFanout.test.ts, tests/integration/attribution-routes.test.ts, tests/e2e/attribution-feature-alive.test.ts. On 28 December 2026, 39 of 39 questions reached no other computer. The same question sent by hand to one of them was answered in 0.4 seconds. Right after the installation the same questions are asked again and the answering computers are counted.

### Seen before

- **Searched:** every caller that asks other computers through the list, earlier changes of the list, and the tests of the search.
- **Found:** the list is exact on purpose and has refused unknown fields since it exists. The tests of the search asked the other computer directly, past the list, so they stayed green.
- **Differs:** the test now puts the real list between the two computers. A new field that is missing there turns it red.

### Constitution check

One completed run on 28 December 2026, 113 standards, two possible points.

- **Are five rewordings a limit where judgment belongs?** The code stays. The model that writes the rewordings has always been asked for at most five, and both sides cut there today. The list only names the same five. A sixth is never written, so none is refused.
- **Is it proven that the search reaches every computer again?** Right, and the text was changed. The tests go through the real list and the signed way, but not between two real computers. After the installation the same questions are asked again and the answering computers are counted; that look is registered with a date.

### Second-pass review

**Reviewer:** Identity, a session that did not write the change, read the full difference on 28 December 2026.

**Verdict:** PASS on the code

1. The word that stands in for a missing token stays on the machine. The signed way is set up once at the start and never taken away, and it is chosen before the first wait.
2. A question on the list either gets the signed answer or fails. It is never sent again directly.
3. The other machine receives only the machine, the question and the time limit.
4. The two new cases use the shared transport with a question of the same kind. This is a reading of the code only, not a trial between two real machines.
5. After the first pass the green run failed in one case and showed two faults in this change: a limit of 200 characters that the shared helper refuses, and a line break that came back into a long statement. Both are repaired, and the case now covers both. The reader read these lines again on the same day: PASS.
6. A very long statement in a script such as Chinese can be longer than another machine accepts. It is then refused and counted as "could not be asked", never as "nothing found".

Tier 1. Runtime file: src/core/poolRouteGet.ts, src/core/attribution/attributionRuntime.ts, src/core/attribution/peerFanout.ts, src/core/attribution/sourceLookup.ts, src/server/attributionRoutes.ts. Test file: tests/unit/pool-route-get.test.ts, tests/unit/attribution/peerFanout.test.ts, tests/integration/attribution-routes.test.ts, tests/e2e/attribution-feature-alive.test.ts.

- **Harm removed.** A statement whose original stands only on another computer is not found, so a true credit can look unfounded. The new search sent fields that the list of permitted questions did not know, and the asking computer refused its own question.
- **Smallest change.** The list learns the new fields, each with its form. This is the simplest way that holds: the list is what both sides check. Rewordings get numbered names, because the list refuses a name that comes twice.
- **Left out on purpose.** A wider list, a second try without the signature, and any change of what another computer may show.
- **Over-block and under-block.** A question whose claim or rewording is in a form the list does not take is refused as before. Rewordings that would make the question too long are left out.
- **Failure.** If a computer refuses or does not answer, it is named in the answer and the others still count.
- **Does the server wait?** No longer than before: all computers are asked at the same time, for at most six seconds.
- **Layer and authority.** None is added. The other computer shows what it showed before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** This is the repair: the question goes to every computer again. An older computer that does not know the new fields refuses, is named as not asked, and is not asked a second time without the signature.
- **External surfaces.** GET /attribution/find: a search without a result carries one more warning. Between computers the field for rewordings is now phrase0 to phrase4.
- **Rollback.** Revert the commit. Nothing is stored.
- LIVE: on with the installation, between computers that both have it

### Seen before

- **Searched:** every caller that asks other computers through the list, earlier changes of the list, and the tests of the search.
- **Found:** the list is exact on purpose and has refused unknown fields since it exists. The tests of the search asked the other computer directly, past the list, so they stayed green.
- **Differs:** the test now puts the real list between the two computers. A new field that is missing there turns it red.

### Constitution check

One completed run on 28 December 2026, 113 standards, two possible points.

- **Are five rewordings a limit where judgment belongs?** The code stays. The model that writes the rewordings has always been asked for at most five, and both sides cut there today. The list only names the same five. A sixth is never written, so none is refused.
- **Is it proven that the search reaches every computer again?** Right, and the text was changed. The tests go through the real list and the signed way, but not between two real computers. After the installation the same questions are asked again and the answering computers are counted; that look is registered with a date.

### Framework generality

No framework difference. The server asks the other computers, whichever framework a session runs on.
