# Side-Effects Review — Group: agents can check their time estimates, and reply checks keep a place

**Version / slug:** `group-checked-estimates-and-a-kept-place`

**Change class:** capability — ladder: not applicable: an optional record without an automatic decision, and two approved defaults of protections that exist already

1. **Harm, one per member:** (1) An agent that estimates similar work again had no way to compare its earlier guesses with the time until delivery. (2) On 25 June background work filled the limit, and a reply check could not get a place.
2. **Smallest change:** (1) The assigned conversation can record a start and an optional estimate in the history of the order. The server compares delivered orders by framework, configured model and type of run. (2) Both protections are on by default. A setting that an owner chose stays as it is.
3. **Left out:** (1) The clock starts when the agent records a start, and it includes waiting. Delivery still works without either entry. Deadlines stay as they are, and no reminder is sent. (2) The limit of eight places stays. A seventh reply check at the same moment can wait although a place is free. The reviewer found no case of that.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Agents can compare order estimates with time to delivery | group-checked-estimates-and-a-kept-place.md | upgrades/side-effects/checked-estimates-and-a-kept-place.eli16.md |
| Instar reserves reply capacity and retries vetoed cleanup less often | group-checked-estimates-and-a-kept-place.md | upgrades/side-effects/checked-estimates-and-a-kept-place.eli16.md |

The members share no file. Each was read alone by somebody other than its author.

## Decision points

- **Why together:** both help an agent to plan with what its computer and its own record show, and they are independent. One test run serves them, and each can be undone alone.
- **What is run:** the members' own test lists and all tests that read whole source folders, on this head joined with the main branch, and the type check of the whole program.
- **Interactions between the members:** none; no member reads what another one writes.
- **Which setting removes it?** For the order times no setting is added. Two existing settings are now on when nobody chose otherwise.

## Side-effects questions

1. **Over-block:** An estimate that is not a whole positive number, or a session outside the assignment, leaves no timing entry. Neither is needed to deliver. With the usual eight places each kind gets six at most, so a seventh start of one kind can wait up to the configured time.
2. **Under-block:** Two sessions of one conversation can count together when their labels match. The report cannot say which model really answered, nor how good the result was. The reserve does not raise the limit. When both kinds are full, everybody waits as before.
3. **Level of abstraction:** each repair stands in the one place that decides the matter.
4. **Signal vs authority:** No new right. The server checks that the session belongs to the assigned conversation before it records a start. No new right. See docs/signal-vs-authority.md.
5. **Interactions:** none between the members; they share no file. The entries use the history that already records assignment and delivery. Moving only the deadline keeps the recorded start. A cleanup that was refused is tried again after half an hour, or at once when the reason has changed.
6. **External surfaces:** `POST /orders/:id/confirm` takes an optional start and estimate, and `GET /projections/calibration` returns the comparison; No new page and no new message. Repeated refusals are written to the health record of the agent.
7. **Multi-machine posture:** The server where the entry is made records the time. The read joins the copies of all computers and counts the ones it could not read. Each computer counts its own places and its own refused cleanups.
8. **Rollback cost:** revert the commit, or one member's files. For the order times: revert. Nothing stored has to be repaired. For the two defaults: revert, or switch either one off in the settings.

## Framework generality

The server reads the framework and the model label of the session and keeps different labels apart. The limit counts the starts of every framework in the same way.

## Self-action

unbounded-self-action: no timer or job is added.

## Tests

- Without the repair exactly 24 of the 92 cases in its three test files fail. With it all 31232 cases of the 1485 named files pass. Fifteen more files run in the joined run before the landing.
- Without the change exactly the four planned cases fail. With it all 64,798 cases of its three runs pass. Nineteen more files run in the joined run before the landing.

## 6b. Operator-surface quality

No page shows the order times. No page changes for the two defaults.

## 6c. Delight the user

What was wrong or incomplete is right.

No visible change: no rendered screen differs.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No timer or job is added. The comparison is calculated when it is asked for. No timer is added for it. The pause makes an existing repetition rarer, half an hour instead of every look.

## Seen before

- **Searched:** see each member's section, by its author.
- **Found:** see each member's section, and what a comparison with every landed paper gives:
  - Agents can compare order estimates with time to delivery: Earlier landed changes: none near. Words searched: estimates, assigned, estimate, compare, assignment, delivery, labels, medians.
  - Instar reserves reply capacity and retries vetoed cleanup less often: Earlier landed changes: none near. Words searched: vetoed, seventh, reserves, reduced, alignment, reserve, simultaneous, constitutional.
- **Differs:** The existing summary measures from assignment to delivery against the due date. This measures from the recorded start against an estimate. Both protections existed already and ran only for development agents. This changes their default.

## Constitution check

Checked for each change by 1 January 2027 (one check for the order times; one check for the two defaults), every run completed; every point is answered in the member's record: One check of the order timing against 113 standards with five questions, all answered in the record, One check of the two defaults against 113 standards with three findings on an earlier draft: one answered by the recorded incident, two about a part that is no longer in the package.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author of any member or of this composition. The verdict on the combined commit is given with the hand-in.

## Member: Agents can compare order estimates with time to delivery

- **Harm:** An order had a deadline and a delivery record. Neither said how long the assigned agent expected the work to take. An agent estimating similar work had no way to compare those guesses with delivery times.
- **Smallest change:** Let the assigned conversation record a start and an optional estimate in the order history. Use server times to compare delivered orders by framework, configured model and type of run.
- **Left out on purpose:** The clock starts when the agent records a start. It includes waits and cannot show when work actually began. Delivery can still happen without either entry. The comparison leaves deadlines alone and sends no reminders.

LIVE: on with the installation

### Summary of the change

The server records the time and session details on confirmation and delivery. A separate mark distinguishes a worker starting an order from someone agreeing to its terms. The report reads the merged order history on request.

### Decision-point inventory

The report groups deliveries by framework, model label and run type. It checks the labels at the recorded start, any later estimate and delivery. Only matching known labels and a delivery attributed to the assigned conversation qualify for medians. Each median needs ten eligible entries in its own category.

### 1. Over-block

An invalid estimate or a session outside the assignment can prevent a timing entry. Neither is required to deliver.

### 2. Under-block

Two sessions in the same assigned conversation can count together if their labels match. The report cannot establish which model actually answered or whether the result met an independent check.

### 3. Level-of-abstraction fit

Simplest sound route: The existing order history already records delivery and changes of assignment. Keeping the optional start there lets the report use the same events.

### Framework generality

The server reads the session framework and model, folds uppercase letters to lowercase and keeps distinct aliases separate. It looks up autonomous runs by the mapped session identifier, including replacements after a restart.

### 4. Signal and authority

The server checks that the session belongs to the assigned conversation before recording a start or later estimate. This checks the recorded assignment. A shared credential alone cannot prove who sent the request. See docs/signal-vs-authority.md.

### 4b. Judgment-point check

The server computes elapsed time and divides it by the recorded estimate for each eligible order. It reports the median of those ratios. The agent decides whether those runs are useful for the next estimate.

### 5. Interactions

Starting work leaves the order terms and deadline alone. Changing the assigned conversation starts a fresh comparison, even if the work later returns. Moving the deadline alone keeps the original start.

### 6. External surfaces

The agent receives the optional start instruction alongside delivery instructions. This changes no screen, button or alert. The assigned session can send start=true and an optional estimateMinutes to POST /orders/:id/confirm. GET /projections/calibration uses the existing order service and requires authentication.

### 7. Multi-machine posture

The originating server records the time and labels before forwarding. The report combines copies by order and counts unreadable computers. The first copy of an event wins even if a later copy has more timing details. A slow clock can place the start before the handover.

### 8. Rollback cost

Revert the commit. No migration or state repair.

### Conclusion

An agent can see how often estimates were recorded and how the typical delivery time compared with those estimates. Without the change, 24 planned cases fail. The instructions omit the start step, confirmation expects order terms, and the server has no comparison to read. Agents cannot record a first or later estimate, distinguish runs across transfers and restarts, or check which deliveries qualify for a median.

### Class-Closure Declaration

`unbounded-self-action`: closure n/a. The report runs when requested. A repeated start leaves the first recorded start in place. There is no new timer, retry loop or notification.

### Evidence pointers

tests/e2e/orders-come-back-alive.test.ts, tests/integration/orders-routes.test.ts and tests/unit/orders-store-service.test.ts. Without the change, 24 planned cases fail. The instructions omit the start step, confirmation expects order terms, and the server has no comparison to read. Agents cannot record a first or later estimate, distinguish runs across transfers and restarts, or check which deliveries qualify for a median.

### Seen before

- **Searched:** The order summary, the order history and the projection calibration design.
- **Found:** The existing summary measures time from assignment to delivery and compares delivery with the due date.
- **Difference:** The new read measures from the recorded start and compares elapsed minutes with an explicit estimate.

### Constitution check

On January 1 we checked the change against 113 standards and raised five questions.

**Judgment within floors.** The requested comparison reports sample size even when fewer than ten deliveries qualify. The minimum applies only to a published median. It keeps a single observation from appearing as a typical duration. Ten is a design choice. The report cannot establish that ten is statistically sufficient. The agent can estimate and deliver with any sample size.

**Maturation.** This is a read of order history and an optional entry on the existing order. It never chooses a deadline, changes an estimate, initiates work or contacts a person. There is no automatic decision to promote through operating modes. The first week’s check measures how often the comparison has usable data.

**Cross-machine evidence.** A late clock can put a start before the transfer. When duplicate events differ, the first copy can lack details available on the other. The report counts unknown durations and excludes negative elapsed times from medians, but a positive interval can include clock error. Treat the results as recorded elapsed time including waits. They cannot establish labor time or support automatic enforcement.

**Principal.** The server checks the assigned conversation and compares the recorded closing conversation. Several people or sessions could share it. The timing record grants no authority to accept an order, change its terms or deliver it for another conversation. It cannot identify a person.

**Manual work.** The order itself carries the start instruction. A worker must supply its own estimate if it has one. The server records time and session labels and computes coverage automatically. An omitted start remains visible as missing evidence. Inferring it from assignment or a deadline would count queued time as work.

### Second-pass review

**Reviewer:** Project Metrics, independent of Codex Builder Two.

**Verdict:** PASS on the code. The reviewer read the full initial patch and both revisions through 23dd3064. The final revision corrects session identification after a restart and limits unreadable start markers to the last assignment. Project Momentum compared the patch and changed lines after the move to 5ed7bb88 on 6830cb6c. They match. The review was by reading. Test results are recorded separately.

The later test-only revision 3dd7597e keeps the same source. It compares HTTP status codes directly and checks that valid start requests resolve with the expected order. The new test assertions were added after the code review.

Tier 1. Runtime file: src/core/DerivedWaits.ts, src/data/awareness/orders-come-back.md, src/orders/OrderService.ts, src/orders/OrderStore.ts, src/orders/orderCalibration.ts, src/orders/orderModel.ts, src/orders/orderWiring.ts, src/server/CapabilityIndex.ts, src/server/orderRoutes.ts and src/server/routes.ts. Test file: tests/e2e/orders-come-back-alive.test.ts, tests/integration/orders-routes.test.ts and tests/unit/orders-store-service.test.ts.

- **Harm removed.** An order had a deadline and a delivery record. Neither said how long the assigned agent expected the work to take. An agent estimating similar work had no way to compare those guesses with delivery times.
- **Smallest change.** Let the assigned conversation record a start and an optional estimate in the order history. Use server times to compare delivered orders by framework, configured model and type of run.
- **Left out on purpose.** The clock starts when the agent records a start. It includes waits and cannot show when work actually began. Delivery can still happen without either entry. The comparison leaves deadlines alone and sends no reminders.

LIVE: on with the installation
- **Over-block and under-block.** A valid delivery can be left out of the medians when a session label is missing or changes. The counts show these exclusions.
- **Failure.** If the session lookup fails, its labels become unknown. Missing starts and negative durations leave the duration unknown. The report flags computers it could not read.
- **Does the server wait?** Reading the comparison takes a fresh look at the available order copies. Delivery never waits for an estimate.
- **Layer and authority.** The server checks that the session belongs to the assigned conversation before recording a start or later estimate. This checks the recorded assignment. A shared credential alone cannot prove who sent the request. See docs/signal-vs-authority.md.
- **Multi-machine posture.** The originating server records the time and labels before forwarding. The report combines copies by order and counts unreadable computers. The first copy of an event wins even if a later copy has more timing details. A slow clock can place the start before the handover.
- **External surfaces.** The agent receives the optional start instruction alongside delivery instructions. This changes no screen, button or alert. The assigned session can send start=true and an optional estimateMinutes to POST /orders/:id/confirm. GET /projections/calibration uses the existing order service and requires authentication.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation. One week after installation, check the report for coverage, missing starts and eligible comparisons in each category. A category below ten should still say “too few”.

### Seen before

- **Searched:** The order summary, the order history and the projection calibration design.
- **Found:** The existing summary measures time from assignment to delivery and compares delivery with the due date.
- **Difference:** The new read measures from the recorded start and compares elapsed minutes with an explicit estimate.

### Constitution check

On January 1 we checked the change against 113 standards and raised five questions.

**Judgment within floors.** The requested comparison reports sample size even when fewer than ten deliveries qualify. The minimum applies only to a published median. It keeps a single observation from appearing as a typical duration. Ten is a design choice. The report cannot establish that ten is statistically sufficient. The agent can estimate and deliver with any sample size.

**Maturation.** This is a read of order history and an optional entry on the existing order. It never chooses a deadline, changes an estimate, initiates work or contacts a person. There is no automatic decision to promote through operating modes. The first week’s check measures how often the comparison has usable data.

**Cross-machine evidence.** A late clock can put a start before the transfer. When duplicate events differ, the first copy can lack details available on the other. The report counts unknown durations and excludes negative elapsed times from medians, but a positive interval can include clock error. Treat the results as recorded elapsed time including waits. They cannot establish labor time or support automatic enforcement.

**Principal.** The server checks the assigned conversation and compares the recorded closing conversation. Several people or sessions could share it. The timing record grants no authority to accept an order, change its terms or deliver it for another conversation. It cannot identify a person.

**Manual work.** The order itself carries the start instruction. A worker must supply its own estimate if it has one. The server records time and session labels and computes coverage automatically. An omitted start remains visible as missing evidence. Inferring it from assignment or a deadline would count queued time as work.

### Framework generality

The server reads the session framework and model, folds uppercase letters to lowercase and keeps distinct aliases separate. It looks up autonomous runs by the mapped session identifier, including replacements after a restart.

## Member: Instar reserves reply capacity and retries vetoed cleanup less often

## S2590 · Rollout of two defaults

Rows 4 and 25 reserve reply-check capacity and back off repeated cleanup attempts after a veto. Reduced source head: a89d0785ef8dcd7419b92bbd24935736a10f7dd2. Constitutional Alignment passed the reduced source and tests by inspection. The source and test patches are unchanged on the carried base. The Chief of Staff authorized this rollout.

With the default eight-slot ceiling, background work and reply checks are each limited to six slots. A seventh simultaneous reply check can wait up to the configured acquisition timeout even if a slot is free. The reviewer found no observed instance.

The reservation addresses the June 25 incident in which background work filled the ceiling and a reply check could not get a slot. The reserve can be set to zero. The possible wait for a seventh reply check preserves two places for background safety work.

An agent whose owner chose a different setting keeps that choice. This update does not switch it on for them.

Constitutional Alignment (765532e5) passed source and tests by inspection on a89d0785.

### Constitution check

The December 31 run checked 113 standards and raised three findings on the earlier three-row draft. Constitutional Alignment passed the reduced source head a89d0785 (765532e5).

Rule 57 is met because the reservation addresses the June 25 incident documented in spawn-cap-interactive-priority.md. The existing host ceiling is preserved and the reserve can be zero. The possible wait for a seventh simultaneous reply check preserves background safety capacity and has not been observed.

The Rule 72 and 94 findings concerned row 18, which is excluded from this package. No waiver was used.

### Second-pass review

**Reviewer:** echo-constitutional-alignment. The source verdict applies to a89d0785ef8dcd7419b92bbd24935736a10f7dd2.

### Carried test results

- On the carried base, the four planned cases failed without the change (scr-jrecordsforall5Rm-0079f64d). The fix passed 64,798 cases across hrow:recordsforall5LG, hrow:recordsforall5LGm and hrow:recordsforall5LGrm. Types passed.
- Nineteen files listed in owed-joined.txt remain for the joined run.

Rows 4 and 25 reserve reply-check capacity and back off repeated cleanup attempts after a veto. Reduced source head: a89d0785ef8dcd7419b92bbd24935736a10f7dd2. Constitutional Alignment passed the reduced source and tests by inspection. The source and test patches are unchanged on the carried base. The Chief of Staff authorized this rollout.

With the default eight-slot ceiling, background work and reply checks are each limited to six slots. A seventh simultaneous reply check can wait up to the configured acquisition timeout even if a slot is free. The reviewer found no observed instance.

The reservation addresses the June 25 incident in which background work filled the ceiling and a reply check could not get a slot. The reserve can be set to zero. The possible wait for a seventh reply check preserves two places for background safety work.

An agent whose owner chose a different setting keeps that choice. This update does not switch it on for them.

Constitutional Alignment (765532e5) passed source and tests by inspection on a89d0785.

### Carried test results

- On the carried base, the four planned cases failed without the change (scr-jrecordsforall5Rm-0079f64d). The fix passed 64,798 cases across hrow:recordsforall5LG, hrow:recordsforall5LGm and hrow:recordsforall5LGrm. Types passed.
- Nineteen files listed in owed-joined.txt remain for the joined run.
