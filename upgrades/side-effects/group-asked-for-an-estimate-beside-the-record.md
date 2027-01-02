- **Harm:** The comparison of estimates with real time had almost nothing to compare. The order letter called the estimate optional and asked for a second call, so nearly no order carried one. The record of earlier work stood on a page that nobody opened while estimating.
- **Smallest change:** The first letter or notice of an order asks once for the minutes of work and shows a line of calendar history beside the question. The answer can ride on a letter the agent sends anyway. The server records by itself when an order reached a session, apart from the start of work.
- **Left out on purpose:** An agent that gives no estimate is not stopped and not asked again. No order is refused or held for it. The history line tells all sorts of orders together, because no order says what sort of work it is. It measures calendar time with waits included, never working time. Comparing similar tasks and measuring worked time are separate follow-ups. An older version cannot read an order with the new receipt entry from another computer until it is updated too, so all computers of one agent should update in the same round. It still reads its own orders.

# Side-Effects Review — Group: an agent is asked how long its work will take and sees how long it took before

**Version / slug:** `group-asked-for-an-estimate-beside-the-record`

**Change class:** capability — ladder: not applicable: it adds one question and one line of recorded history to an order letter, decides nothing, calls no model, and a revert takes it away

## Summary of the change

The order letter asks for minutes of work once per assignment. Minutes are accepted on a progress letter with orderId, on confirm, on reschedule and on POST /commitments. The first estimate before delivery counts; later ones are kept apart. One receipt per assignment records that an order reached a session.

## Composition

The single member is upgrades/side-effects/asked-for-an-estimate-beside-the-record.md, with its plain record upgrades/side-effects/asked-for-an-estimate-beside-the-record.eli16.md and its release fragment upgrades/next/asked-for-an-estimate-beside-the-record.md.

## Decision-point inventory

From ten orders the line shows a median, one in four and one in ten. Under ten it says too few. Minutes must be positive whole numbers; anything else on a promise is refused with a plain reason.

## 1. Over-block

POST /commitments refuses an estimate that is not a positive whole number of minutes. A promise without an estimate is accepted as before.

## 2. Under-block

An agent can still ignore the question. Such an order counts as having no estimate and is named so.

## 3. Level-of-abstraction fit

Simplest sound route: The order service already holds the records and writes the letter, so the question, the line and the receipt belong there.

## Framework generality

The same for every agent framework. The history names the framework when it has to fall back to a wider group.

## 4. Signal and authority

The line and the question are information. They decide nothing, hold nothing and close nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No model decides anything here. The agent that gets the order gives its own estimate.

## 5. Interactions

The existing comparison from a recorded start stays. The receipt is never called a start of work. The reminder before the day and the overdue notice do not ask again.

## 6. External surfaces

One question and one history line in order letters, one field on POST /commitments and its answer, a short form of GET /projections/calibration. No message to a person.

## 6b. Operator-surface quality

No page, button or notice for a person changes. Only agents read the new lines.

## 6c. Delight the user

The person is not asked anything and gets no extra message. Estimates can become more honest because the agent sees its own record.

- Screenshots: no visible change — only letters between agents and one answer of the server change.

## 7. Multi-machine posture

Receipts and estimates travel with the order between the computers of one agent and count once per assignment. Promise figures cover the computer that answers.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

Agents estimate with their own record in view, and the comparison gets figures without an extra call. Without the change, the letter does not ask, no history line exists, no receipt is kept, minutes on a progress letter are lost, a promise drops its estimate and the calibration page has no group for promises.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The order closes as before. The question is asked once per assignment.

## Evidence pointers

tests/unit/orders-store-service.test.ts, tests/integration/orders-routes.test.ts and tests/e2e/orders-come-back-alive.test.ts. Without the change, the letter does not ask, no history line exists, no receipt is kept, minutes on a progress letter are lost, a promise drops its estimate and the calibration page has no group for promises.

## Seen before

- **Searched:** Earlier work on estimates, starts and deliveries of orders.
- **Found:** The comparison by model and run type with an optional estimate.
- **Difference:** The question now comes with the order, and the answer needs no second call.

## Constitution check

One completed run, 113 standards, 5 possible points, answered here. The checker used the title, harm, smallest change and story. One sentence of the papers was changed for the second point.

- **Does a new ability need its own path to maturity?** It adds one question and one line of recorded history to letters between agents. It decides nothing, holds nothing and calls no model, so there is no stage in which it would be tried in practice first. It is on for every agent with the installation.
- **Can waiting time make an honest estimate look wrong?** It could if the line compared the two, so it does not. The line shows calendar time by itself, says that waits are included, and gives no ratio to the estimate. The papers no longer say that an agent can judge its estimate from this line alone. Worked time is measured by its own change.
- **Is asking once too strict?** The question is asked once, but an estimate is welcome at any time before the delivery. The agent can send one with any later progress letter or a new date. The first counts for the comparison and later ones are kept apart. The single question keeps a busy agent from being asked again on each reminder.
- **Does an older version lose an order?** No. The strict reading applies only to orders read from another computer. Until that computer is updated, it reports the order of the newer one as unreadable and shows it again after its own update. A computer that goes back to the older version goes on reading its own orders and passes over the new entry. All computers of one agent should be updated in the same round, and the papers say so.
- **Are the later parts tracked?** Yes. Worked time and the record of named waits are changes of their own that are already being built. Comparing tasks of the same sort needs a field that no order carries today and stays named as a limit.

## Second-pass review

**Reviewer:** Project Metrics, another session than the builder.

**Verdict:** PASS on the code on 2 January 2027 (message b8d436c0).

1. A second reviewer, Project Momentum, read the meaning and passes it (message 1504945f).
2. A machine that cannot be read leaves the last complete history in place.
3. The line shows the long cases beside the median and never divides calendar time by minutes of work.
4. The arrival of an order is kept apart from the start of work.
5. An older version cannot read an order with the new entry from another computer. The papers name this limit.
6. Both reviewers read the source and did not run the full suites. The results stand in the evidence.
