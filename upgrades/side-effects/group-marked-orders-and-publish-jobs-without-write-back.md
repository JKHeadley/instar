# Side-Effects Review — Group: an order between sessions is marked by its sender, and two publish jobs write nothing back

**Version / slug:** `group-marked-orders-and-publish-jobs-without-write-back`

**Change class:** correction — corrects: observed: on 26 December 2026, in the order store of a running agent, nearly every order was a guess read out of a time in a letter, and the sessions that gave orders had never received a morning list; a publish run ended red after npm had taken the package, on 20 and 28 October and on 26 December 2026 — surface: orders between the sessions of one agent, sent with POST /messages/send and the publish workflows of threadline-core and instar-witness

1. **Harm, one per member:** (1) When a letter between two sessions of an agent named a time, the server filed an order by itself, although most of these letters were reports. The real orders were lost among them, and the session that did give an order never got its morning list of late ones. Counted in the order store of a running agent on 26 December 2026. (2) After every publish the job pushed the new number to main. When another landing came in between, the push was refused and the run ended as failed although npm had the package. Seen on 20 and 28 October and on 26 December 2026.
2. **Smallest change:** (1) The search for a time in the text goes, and one field takes its place: orderDueAt in POST /messages/send makes the letter an order. The one condition that kept every morning list back goes too. (2) The writing step goes from both workflows, and with it the release token. The instar-witness job takes over the choice of the number, the protected environment and the npm version that the other job already has.
3. **Left out:** (1) POST /orders, the pass that reminds and starts a session, the end of an old row after seven days, and the count of open promises itself, which gets a change of its own. Every stored row stays. (2) A separate test job for instar-witness, and the npm account settings, which the agent that holds the account sets after the landing.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| A letter between sessions is an order by the field orderDueAt, not by a time in its text; messages route, order pass, guide | group-marked-orders-and-publish-jobs-without-write-back.md | upgrades/side-effects/marked-orders-and-publish-jobs-without-write-back.eli16.md |
| Two npm publish jobs take the next free number from npm and write nothing back; two workflow files | group-marked-orders-and-publish-jobs-without-write-back.md | upgrades/side-effects/marked-orders-and-publish-jobs-without-write-back.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** each corrects one thing that was seen, one in the order store of a running agent and one in publish runs, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** None is needed; a revert does.

## Side-effects questions

1. **Over-block:** A letter whose orderDueAt has no zone, lies in the past or stands in a report is refused with the reason before anything is sent. A letter without the field is never refused for it. The instar-witness job can no longer publish from a branch other than main; that is intended.
2. **Under-block:** A session that writes a date only into the text gives no order; the guide says so. When the receiving session has ended, the order may stay unrecorded; the answer then says so and names the other way. A publish that npm itself refuses still ends as failed, and so does a run in which npm does not answer. Two publishes within a few minutes can both read the old number; npm refuses the second, as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** no member gains authority. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The lead session now owes an order like any other; before, letters to it were left out. A report still starts no ended session. The ordinary release job is another workflow and still writes its own number.
6. **External surfaces:** one field and two possible words in the answer of POST /messages/send, one line in the notice of an order, and the morning list between sessions; two publish jobs on the code host: they no longer hold a token that can write to main.
7. **Multi-machine posture:** as in the members' records: the machine that sends a letter records its order, and the machine that runs the order pass takes it over; the publish jobs run on the code host and share nothing between machines.
8. **Rollback cost:** revert the commit, or one member's files. No migration: orders already recorded stay valid, and older code reads them. A version npm has already taken stays there.

## Framework generality

The letter, the order and the list are the same for claude-code, codex-cli and gemini-cli sessions. The publish jobs run on the code host and start no session.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- orders: on the old code with the new tests exactly nine of 44 cases of three files fail, as planned. With the change, joined with main of 26 December, 1912 cases of 92 files pass and one is switched off in main itself.
- npm publish: 14 cases on both workflows; on the old workflows 7 of them fail, as planned. With the change, joined with main of 26 December, 43 of 43 cases of three files pass. The workflows themselves were not started, because that would publish a version.

## 6b. Operator-surface quality

No new button. A line in the notice of an order names its letter, and the line below each letter is shorter; both are read by sessions.

## 6c. Delight the user

An order is what a session gave on purpose, and a publish that worked is not shown as failed.

No visible change: no page of the dashboard or the app differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry. The morning list goes once a day to each session that gave an order, as before to those it reached; the record of what was sent still prevents a second one.

## Seen before

- **Searched:** see each member's section, by its author (2026-12-26).
- **Found:** see each member's section.
- **Differs:** each correction stands in the one place where the gap was.

## Constitution check

Checked once for each change on 26 December 2026, both runs completed; every point is answered in the member's record: one run for the orders, 113 standards, six possible points, all answered in the record, one run for the npm jobs, five points, three led to a change and two are answered in the record.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: A time in a letter between sessions no longer files an order

- **Harm:** when one session of an agent wrote to another and its letter named a time, the server filed an order by itself. Most of these letters were reports. The store filled with orders nobody had given, the real ones could not be found among them, and the number of open promises was far too high. The session that did give an order never got its morning list of late ones, because its name counted as not proven. Counted in the order store of a running agent on 26 December 2026.
- **Smallest change:** the search for a time in the text goes, and one field takes its place: orderDueAt in POST /messages/send makes the letter an order. The one condition that kept every morning list back goes too.
- **Left out on purpose:** POST /orders and everything done with an order, the pass that reminds and starts a session, confirming or dismissing an old row and its end after seven days, the mark "report": true, and the count of open promises itself, which gets a change of its own. No stored row is deleted.

### Summary of the change

POST /messages/send validates orderDueAt before the send and records the order after it, with the sender still marked as not proven. The text search orderCaptureSpeech.ts is removed. The retry key is a digest of subject, text, minute and receiver. The morning list leaves out rows nobody confirmed and goes to issuers that only named themselves. The guide and the specification say the same. Tier 1.

### Decision-point inventory

One: the pass sent the morning list only when at least one order came from a proven issuer. That condition is removed, because between the sessions of one agent it was never met.

### 1. Over-block

A date without a zone is refused, also when the sender means the local time. That is on purpose: a guess about the zone would be the same fault again.

### 2. Under-block

A session that gives a false name can have a list of foreign orders sent to another session of the same agent. It starts nothing, closes nothing and goes to no person. A session that writes a date only into the text gives no order; the guide says so.

### 3. Level-of-abstraction fit

Simplest sound route: the route that sends the letter: only there is it known that the sender means an order, and only there can a wrong date be refused before the letter is gone.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the letter, the order and the list are the same for each.

### 4. Signal and authority

The field says that a letter is an order. It proves nothing about who sent it; the order keeps its issuer as not proven, as before. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

A judgment goes: the program no longer decides from the text whether a letter is an order. No model call is added.

### 5. Interactions

POST /orders records an order in the same way and stays. If the lead session gets an order, it now owes it like any other; before, letters to it were left out because they were mostly reports. The number of open promises still counts real orders; taking them out is a change of its own.

### 6. External surfaces

One more field and two possible words in the answer of POST /messages/send, one line in the notice of an order that names its letter, a shorter line below each letter, and the morning list between sessions. Nothing goes to a person.

### 7. Multi-machine posture

The machine that sends the letter records the order, as before; the machine that runs the order pass takes it over. When these are two machines, the notice of the order can reach the receiver a few minutes later than the letter. A receiver on another machine is looked up there, and the answer waits at most 5 seconds for it. An older version does not know the field and says nothing about an order, which the guide explains.

### 8. Rollback cost

Revert the commit. Orders already recorded stay valid; older code reads them.

### Conclusion

An order is what somebody gave on purpose, and it comes back to the one who gave it. Counted on 26 December 2026 in the order store and in the record of sent notices of one running agent. No time was measured.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop and no new timer. One notice per new order and one list per session and day, both behind the existing record of what was sent.

### Evidence pointers

tests/integration/orders-routes.test.ts, tests/unit/orders-pass.test.ts, tests/e2e/orders-come-back-alive.test.ts; removed with the text search: tests/unit/order-capture-speech.test.ts, tests/unit/orders-capture-one-per-instruction.test.ts. Counted on 26 December 2026 in the order store and in the record of sent notices of one running agent. No time was measured.

### Seen before

- **Searched:** every place that sends a letter or reads the answer, every place that shows or counts orders and promises, the tests, the specification and the guide for agents, what has landed on these files, and open changes.
- **Found:** the text search was narrowed three times: a letter to the lead session, a report, the sender's own promise and a quoted deadline were left out, and one letter to many sessions became one order. The guesses came back each time in another form.
- **Differs:** this change does not narrow the search again; it takes it out. With a field, one letter to two sessions is two orders, because both are really asked.

### Constitution check

One completed run, 113 standards, six possible points, all answered here; the code stays.

- **May a session whose name is not proven give an order?** Yes, as before with POST /orders, and the design says so: identity decides who is told, never what is allowed. The order keeps its issuer as not proven, and every notice says it. The field adds no right that a session did not have.
- **Does the morning list show a session something it may not see?** It holds only orders given in that session's own name. Every session of the agent can already read each list with GET /follow-through/digest, so sending it shows nothing new. With a false name a session could only put its own orders into the list of another.
- **Can the sessions serve different people?** They can, and what a person may see is not decided here. The list goes from session to session, says so, and is never sent to a person. That did not change.
- **Can two real orders become one?** Only when the same session sends the same subject and the same text with the same due minute to the same receiver. That is a letter sent again. Two different senders always get two orders, because the number of an order is also made from its sender.
- **What if the server stops between the letter and its order?** Then the sender gets no answer, so no orderRecorded, and the guide says that an order stands only with that word. Sending the same letter again records it, and it stays one order.
- **Why 5 seconds?** It is a limit for the answer, not for the order. When the look-up on another machine ends later, the order is still recorded. The answer says that it is not known yet and where to look.

### Second-pass review

**Reviewer:** Ladder Operations, which did not build the change and read the whole of src in it. Jobs and Projects read the meaning of the guide, the specification and the change. Both PASS.

**Verdict:** PASS on the code, on 26 December 2026, by reading. The proof are the runs named in this record, not this reading.

1. Both refusals of a wrong field stand before anything is sent or stored. A letter without the field runs as before.
2. The answer waits at most 5 seconds for the order. A failure is told in the answer. An order that is recorded after those 5 seconds is still kept, and the answer says that it is not known yet.
3. The same letter twice is one order; one letter to two sessions is two.
4. The text kept with the order is cleaned of secrets before it is cut.
5. The rule about starting an ended session is untouched: a report starts none, any other letter does.
6. The morning list takes only orders given on purpose. No Security Stalls agreed that the condition which kept the list back may go: a false name could at most send one of the agent's own sessions a list of other orders.
7. Letters to the lead session can now become orders too, because the field is used on purpose. Before, they were always left out.
8. On the first morning after the update the lists can be long, because late orders have piled up. That is expected.
9. Identity and Security Levels confirmed the sentence that the field says a letter is an order and proves nothing about its sender.
10. Limit: a receiver whose session has ended is not always found. The answer then says that no order was recorded and names the other way.

Tier 1. Runtime file: src/server/routes.ts, src/orders/orderModel.ts, src/orders/OrderService.ts, src/orders/FollowThroughPass.ts, src/messaging/MessageFormatter.ts, src/data/awareness/orders-come-back.md; removed: src/server/orderCaptureSpeech.ts. Test file: tests/integration/orders-routes.test.ts, tests/unit/orders-pass.test.ts, tests/e2e/orders-come-back-alive.test.ts; removed with the text search: tests/unit/order-capture-speech.test.ts, tests/unit/orders-capture-one-per-instruction.test.ts.

- **Harm removed.** When one session of an agent wrote to another and its letter named a time, the server filed an order by itself. Most of these letters were reports. The store filled with orders nobody had given, the real ones could not be found among them, and the number of open promises was far too high. The session that did give an order never got its morning list of late ones, because its name counted as not proven. Counted in the order store of a running agent on 26 December 2026.
- **Smallest change.** The search for a time in the text goes, and one field takes its place: orderDueAt in POST /messages/send makes the letter an order. The one condition that kept every morning list back goes too.
- **Left out on purpose.** POST /orders and everything done with an order, the pass that reminds and starts a session, confirming or dismissing an old row and its end after seven days, the mark "report": true, and the count of open promises itself, which gets a change of its own. No stored row is deleted.
- **Over-block and under-block.** A letter with a wrong date in the field, with a date that has passed, or marked as a report at the same time is refused with the reason. Before, no letter was refused for its date. A letter without the field is never refused for it.
- **Failure.** If the order cannot be recorded, the letter is sent all the same and the answer carries orderNotRecorded with the reason. A receiver whose session has ended is not always found; the answer then points to POST /orders, which takes the conversation itself.
- **Does the server wait?** Only for a letter with the field: one write on this machine, or up to 5 seconds when the receiver is on another machine. A letter without the field no longer waits at all.
- **Layer and authority.** The field says that a letter is an order. It proves nothing about who sent it; the order keeps its issuer as not proven, as before. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The machine that sends the letter records the order, as before; the machine that runs the order pass takes it over. When these are two machines, the notice of the order can reach the receiver a few minutes later than the letter. A receiver on another machine is looked up there, and the answer waits at most 5 seconds for it. An older version does not know the field and says nothing about an order, which the guide explains.
- **External surfaces.** One more field and two possible words in the answer of POST /messages/send, one line in the notice of an order that names its letter, a shorter line below each letter, and the morning list between sessions. Nothing goes to a person.
- **Rollback.** Revert the commit. Orders already recorded stay valid; older code reads them.

### Seen before

- **Searched:** every place that sends a letter or reads the answer, every place that shows or counts orders and promises, the tests, the specification and the guide for agents, what has landed on these files, and open changes.
- **Found:** the text search was narrowed three times: a letter to the lead session, a report, the sender's own promise and a quoted deadline were left out, and one letter to many sessions became one order. The guesses came back each time in another form.
- **Differs:** this change does not narrow the search again; it takes it out. With a field, one letter to two sessions is two orders, because both are really asked.

### Constitution check

One completed run, 113 standards, six possible points, all answered here; the code stays.

- **May a session whose name is not proven give an order?** Yes, as before with POST /orders, and the design says so: identity decides who is told, never what is allowed. The order keeps its issuer as not proven, and every notice says it. The field adds no right that a session did not have.
- **Does the morning list show a session something it may not see?** It holds only orders given in that session's own name. Every session of the agent can already read each list with GET /follow-through/digest, so sending it shows nothing new. With a false name a session could only put its own orders into the list of another.
- **Can the sessions serve different people?** They can, and what a person may see is not decided here. The list goes from session to session, says so, and is never sent to a person. That did not change.
- **Can two real orders become one?** Only when the same session sends the same subject and the same text with the same due minute to the same receiver. That is a letter sent again. Two different senders always get two orders, because the number of an order is also made from its sender.
- **What if the server stops between the letter and its order?** Then the sender gets no answer, so no orderRecorded, and the guide says that an order stands only with that word. Sending the same letter again records it, and it stays one order.
- **Why 5 seconds?** It is a limit for the answer, not for the order. When the look-up on another machine ends later, the order is still recorded. The answer says that it is not known yet and where to look.

### Framework generality

No difference between claude-code, codex-cli and gemini-cli: the letter, the order and the list are the same for each.

## Member: Two npm publish jobs no longer write their number back to main

### Three questions

1. **Harm removed, and how often:** after every publish the job pushes the new number to main. When another landing comes in between, the push is refused and the run ends as failed although npm has the package. Seen on 20 and 28 October and on 26 December 2026. For instar-witness main has stayed behind npm since 28 October, so its next publish would offer a number npm refuses, and the repair of 6 November never reached npm.
2. **Smallest change:** the writing step goes from both workflows, and with it the release token. instar-witness takes over the choice of the number that threadline-core has, the protected environment and the npm version that npm's sign-in without a stored token needs.
3. **Left out on purpose:** a separate test job for instar-witness (no failure has shown the need), and the npm account settings, which the agent that holds the npm account sets after the landing.

### What is known and what is inferred

- Known: main's number stays behind npm's from now on. It is only a floor: for a minor or major release a person raises it above npm's. No other script, test or package in this repository reads it; the packages that use threadline-core name an exact version from npm.
- Known: when npm does not answer the question for its number, the job stops with npm's own error. Before, it offered main's number, which npm would have refused. The stand-in number served only the very first publish of a package.
- Known: two publishes within a few minutes can both read npm's old number; the second is then refused by npm. That was so before.
- Known: no real publish has run with the changed instar-witness workflow. The agent that holds the npm account starts the first one, after setting npm's trusted publisher for it; this is recorded as an action with an owner and a date.
- Known, an order to keep: the design says the npm key kept in the environment `npm-publish` is limited to the `@sagemindai` scope, and an environment's key goes before the repository's. If it is still there, it cannot publish instar-witness. So the trusted publisher is set before the next change of that package. Landing this change publishes neither package, because no file of either changes.

### What changes

- `.github/workflows/publish-threadline-core.yml`: the step 'Commit version bump' and the release token go.
- `.github/workflows/publish-witness.yml`: the same step goes, the checkout no longer takes the release token, `contents: write` becomes `contents: read`; the higher of the two numbers decides, as in threadline-core; the job runs in the environment `npm-publish` and installs npm 11.5.1 or later first.
- Both workflows: the stand-in number for an npm that does not answer goes; the job stops there.
- `tests/unit/threadline-core-publish-version.test.ts`: runs its cases on both workflows, and expects that no step writes to the repository and that both publish from the protected environment.
- `docs/specs/threadline-standalone-pairing.md` and its short version: the sentences on the version and on the token say what the job does.

### 1. Over-block

A run of the instar-witness workflow from a branch other than main can no longer publish: the environment admits only main. That is intended.

### 2. Under-block

A publish npm itself refuses still ends as failed, as before, and so does a run in which npm does not answer.

### 3. Level-of-abstraction fit

In the two workflows that publish; the number is chosen where both numbers are known.

### 4. Signal vs authority compliance

Rights only shrink: two workflows lose the token that can write to main, one loses the write permission and gains the restriction to main. The npm token and the sign-in permission stay as they are.

### 4b. Judgment-point check

None: two numbers are compared.

### 5. Interactions

The ordinary release job is another workflow and still writes its own number. threadline-mcp already publishes without writing back.

### 6. External surfaces

None.

### 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

### 6c. Delight the user

No visible change.

### Self-action
none: the jobs run when their package changes or when a person starts them, as before.

### Simplest robust route
simplestRobustRoute: Required outcome: a publish that npm has taken ends as succeeded, and the next one gets a free number without a number on main. The wider way, pushing the number again up to five times as the ordinary release job does, is out: it keeps a token that can write to main for a number nobody needs. Failure prevented: a red run after a good publish, and a publish that offers a used number. Guard: the test refuses any step in either workflow that commits, pushes or holds the release token.

### 7. Multi-machine posture
machine-local BY DESIGN: Nothing is stored or shared between machines. Reason: the jobs run on the code host.

### Team posture
Who may see: unchanged. Who may act: only main can publish instar-witness; before, a run started by hand on a branch could too.

### 8. Rollback cost
Revert the commit. Nothing is stored. A version npm has already taken stays there; a revert does not take it back.

### Seen before

- **Searched:** open changes about the two packages, the runs of both workflows, every reader of the two numbers on main, the other workflows that push to main
- **Found:** the refused pushes of 28 October and 26 December in their logs; the publish of 9 November that offered 0.3.0 while npm had 0.3.1
- **Differs:** the publish of 9 November was refused by npm because the account was suspended at that time; the old number would have been refused as well.

### Constitution check

one run, completed, on 26 December 2026, on the draft before the last corrections. It named five possible faults. Three led to a change: npm not answering (Rule 95) now stops the job instead of offering main's number; a test title that claimed more than the test checks ("Verify the State, Not Its Symbol") was reworded; the design sentence on two runs at once (Purpose Rule 4) now says only what holds. The two others concern the steps after the landing ("The Person Decides", "No Deferrals"): no person is asked for anything, because the holder of the npm account is another agent, which has agreed to set the trusted publisher and start the first publish; the step is recorded as an action with an owner and a date. The text after these changes was not checked a second time.

### Second-pass review

**Reviewer:** Code read by a non-author before the seal: PASS on the final code, after the corrections that followed the constitution check. Nothing more can go with the harm still gone; the publish step reads the number the job itself has just written, so it needs no commit; the stand-in number is rightly gone, because both packages exist on npm. The changes of rights were read by the owner of identity and security: PASS on the source (no release token, contents: read, the protected environment), before the stand-in number went; no right has changed since. That the live environment admits only main was read from the code host on 26 December 2026.
 After this reading one internal number was taken out of a sentence of the design document; nothing else changed.
