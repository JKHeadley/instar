# An agent is asked how long its work will take and sees how long it took before: side effects

**Change class:** capability — ladder: not applicable: it adds one question and one line of recorded history to an order letter, decides nothing, calls no model, and a revert takes it away

Tier 1. Runtime file: src/orders/orderCalibration.ts, src/orders/orderModel.ts, src/orders/OrderService.ts, src/orders/OrderStore.ts, src/orders/FollowThroughPass.ts, src/orders/orderWiring.ts, src/monitoring/CommitmentTracker.ts, src/server/orderRoutes.ts, src/server/routes.ts, src/server/CapabilityIndex.ts, src/data/awareness/orders-come-back.md and the design document docs/specs/projection-calibration.md. Test file: tests/unit/orders-store-service.test.ts, tests/integration/orders-routes.test.ts and tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** The comparison of estimates with real time had almost nothing to compare. The order letter called the estimate optional and asked for a second call, so nearly no order carried one. The record of earlier work stood on a page that nobody opened while estimating.
- **Smallest change.** The first letter or notice of an order asks once for the minutes of work and shows a line of calendar history beside the question. The answer can ride on a letter the agent sends anyway. The server records by itself when an order reached a session, apart from the start of work.
- **Left out on purpose.** An agent that gives no estimate is not stopped and not asked again. No order is refused or held for it. The history line tells all sorts of orders together, because no order says what sort of work it is. It measures calendar time with waits included, never working time. Comparing similar tasks and measuring worked time are separate follow-ups. An older version cannot read an order with the new receipt entry from another computer until it is updated too, so all computers of one agent should update in the same round. It still reads its own orders.
- **Over-block and under-block.** An agent reads two more lines in each first order letter.
- **Failure.** If the records cannot be read, the order goes out without the history line. If one machine cannot be read, the last complete history stays. A receipt that cannot be written leaves the time of arrival unknown.
- **Does the server wait?** The history is worked out at most once in three minutes and kept in memory. No timer is added.
- **Layer and authority.** The line and the question are information. They decide nothing, hold nothing and close nothing. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Receipts and estimates travel with the order between the computers of one agent and count once per assignment. Promise figures cover the computer that answers.
- **External surfaces.** One question and one history line in order letters, one field on POST /commitments and its answer, a short form of GET /projections/calibration. No message to a person.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation wherever orders are followed through, which is the default for every agent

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

## Framework generality

The same for every agent framework. The history names the framework when it has to fall back to a wider group.
