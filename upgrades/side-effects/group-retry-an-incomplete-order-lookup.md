- **Harm:** After work moved between computers, older orders briefly appeared to be missing. A result letter went through while its order stayed open. The lookup could give the same answer for a missing order and an incomplete search.
- **Smallest change:** When no current copy turns up, check whether the search reported a computer it could not read or found a record that the order moved. In either case, ask the agent to try again in a minute.
- **Left out on purpose:** Lists, session summaries and letter delivery stay the same. A record that an order moved can outlast the time other computers share closed orders. In that case the advice to try again can persist.

# Side-Effects Review — Group: an order lookup tells the agent when to try again

**Version / slug:** `group-retry-an-incomplete-order-lookup`

**Change class:** correction — corrects: observed: older orders briefly appeared missing after a change of computer and a result letter left an order open — surface: order lookup and the receipt for a result letter

## Summary of the change

OrderService.read now raises order-not-readable with status 503 when it finds no live copy and either has a matching transfer record or receives a nonempty list of unreadable computers. With neither signal it still returns null.

## Composition

The single member is upgrades/side-effects/retry-an-incomplete-order-lookup.md, with its plain record upgrades/side-effects/retry-an-incomplete-order-lookup.eli16.md and its release fragment upgrades/next/retry-an-incomplete-order-lookup.md.

## Decision-point inventory

A current copy takes precedence. Without one, a matching transfer record or a reported read failure prompts a retry. Otherwise the lookup still reports a missing order.

## 1. Over-block

A transfer record can keep prompting retries after a closed order drops out of the shared list.

## 2. Under-block

The reader treats a first page with status 404 or 503 as empty. Without a transfer record or another reported failure the lookup can still report a missing order.

## 3. Level-of-abstraction fit

Simplest sound route: The shared lookup already has the copies and the list of computers it could not read. The change needs no extra request.

## Framework generality

The server gives the same answer to every agent framework.

## 4. Signal and authority

The computer holding the current copy still handles the change to the order. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The session summary keeps its existing coverage information. A wait that was already registered stays pending when the order cannot be read.

## 6. External surfaces

The existing order replies and letter receipt carry the advice. A request to wait for this order can also return 503 with its own retry message.

## 6b. Operator-surface quality

The reply tells the agent when to check again. There is no new page, button or message to a person.

## 6c. Delight the user

The sender can see that the result arrived even when it still needs to check the order. No screen changes.

- Screenshots: no visible change to any page or control.

## 7. Multi-machine posture

A current local copy needs no further search. Otherwise the service uses the existing results from other computers, which can be cached for a minute.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The sender can distinguish sending a result from closing the order when the lookup reports a problem. Without the change, a closing attempt on a moved order reports it missing, a search with an unreadable computer and no transfer record returns no order, and a lookup with only a transfer record gives no retry advice. The route case also checks delivery and the receipt for a sent letter.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The lookup ends with an answer. A later attempt can close the order once a current copy is available. No retry loop is added.

## Evidence pointers

tests/unit/orders-store-service.test.ts, tests/integration/orders-routes.test.ts and tests/e2e/orders-come-back-alive.test.ts. Without the change, a closing attempt on a moved order reports it missing, a search with an unreadable computer and no transfer record returns no order, and a lookup with only a transfer record gives no retry advice. The route case also checks delivery and the receipt for a sent letter.

## Seen before

- **Searched:** I compared the single order lookup, the order list and the letter receipt.
- **Found:** The list already records which computers could not be read. The receipt already explains a failed closure.
- **Difference:** The single order lookup now uses the read failures and records of a move to decide when to suggest another attempt.

## Constitution check

One completed run, 113 standards, 2 possible points, answered here.

- **Does the answer claim that a computer is unreachable when only an old record of a move was found?** It says that the order can't be read yet and asks for another try. An old record of a move can remain after the order has left the shared list, and the answer is then the same. This is written in the design document, and the reviewer decided to leave it. Calling such an order missing would be wrong as well.
- **Why does the agent have to ask again itself?** The record is not changed while it cannot be read, so nothing is lost by waiting. An order that stays open comes back in the daily list and near its due time without anybody asking. A second automatic retry beside that would repeat an action whose sender may have moved on.

## Second-pass review

**Reviewer:** Jobs and Projects, another session than the builder.

**Verdict:** PASS on meaning and code on 1 January 2027 (message 6acbf99b).

1. A missing order and an order whose computer cannot be read are now two answers. The second asks for another try in a minute.
2. Asking to wait for such an order also answers "try again" instead of refusing the request for good.
3. The session summary stays as it is. A session without orders would otherwise get a warning at every start while a computer is away, and could do nothing with it.
4. Known and left: an order closed more than thirty days ago on another computer can still be answered with the advice to try again. Before, it was called missing. Both are wrong for it, and no case was seen where somebody waited on it.
5. The reviewer read the source and did not run the tests. The results stand in the evidence.
