# An order lookup tells the agent when to try again: side effects

**Change class:** correction — corrects: observed: older orders briefly appeared missing after a change of computer and a result letter left an order open — surface: order lookup and the receipt for a result letter

Tier 1. Runtime file: src/orders/OrderService.ts and the design document docs/specs/orders-come-back.md with its plain summary. Test file: tests/unit/orders-store-service.test.ts, tests/integration/orders-routes.test.ts and tests/e2e/orders-come-back-alive.test.ts.

- **Harm removed.** After work moved between computers, older orders briefly appeared to be missing. A result letter went through while its order stayed open. The lookup could give the same answer for a missing order and an incomplete search.
- **Smallest change.** When no current copy turns up, check whether the search reported a computer it could not read or found a record that the order moved. In either case, ask the agent to try again in a minute.
- **Left out on purpose.** Lists, session summaries and letter delivery stay the same. A record that an order moved can outlast the time other computers share closed orders. In that case the advice to try again can persist.
- **Over-block and under-block.** An unrelated computer that cannot be read can cause a retry for an unknown order.
- **Failure.** A direct lookup or delivery request gets 503 for this error. A sent letter keeps its successful send status. If the existing timeout wins, the receipt says the outcome is unknown.
- **Does the server wait?** The reply suggests waiting a minute. It schedules no retry.
- **Layer and authority.** The computer holding the current copy still handles the change to the order. See docs/signal-vs-authority.md.
- **Multi-machine posture.** A current local copy needs no further search. Otherwise the service uses the existing results from other computers, which can be cached for a minute.
- **External surfaces.** The existing order replies and letter receipt carry the advice. A request to wait for this order can also return 503 with its own retry message.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** I compared the single order lookup, the order list and the letter receipt.
- **Found:** The list already records which computers could not be read. The receipt already explains a failed closure.
- **Difference:** The single order lookup now uses the read failures and records of a move to decide when to suggest another attempt.

## Constitution check

One completed run, 113 standards, 2 possible points, answered here.

- **Does the answer claim that a computer is unreachable when only an old record of a move was found?** It says that the order can't be read yet and asks for another try. An old record of a move can remain after the order has left the shared list, and the answer is then the same. This is written in the design document, and the reviewer decided to leave it. Calling such an order missing would be wrong as well.
- **Why does the agent have to ask again itself?** The record is not changed while it cannot be read, so nothing is lost by waiting. An order that stays open comes back in the daily list and near its due time without anybody asking. A second automatic retry beside that would repeat an action whose sender may have moved on.

## Framework generality

The server gives the same answer to every agent framework.
