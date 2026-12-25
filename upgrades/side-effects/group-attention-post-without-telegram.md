# Side-Effects Review — Group: an item raised without Telegram is kept

**Version / slug:** `group-attention-post-without-telegram`

**Change class:** correction — corrects: observed: between 2026-12-18 and 2026-12-24 three agents without Telegram reported seven times that raising an attention item failed with 503 and the item was lost — surface: the attention list of an agent without Telegram shows items its jobs raise

## Summary of the change

Harm. An agent without Telegram cannot raise an attention item. The server answers 503 "Telegram not configured" and the item is lost: seven reports from three agents since December 18, nineteen since November 20. One case was a weekly job that wanted to say that proposals are overdue.
Smallest change. POST /attention writes the item to the local list. Agents without Telegram already have that list, and reading and closing already use it. Every check before that point stays as it is.
Left out. No push to the phone for these items, no fallback to iMessage, and no closing by condition on the local list. The watchdog script that reports a stopped agent through a neighbour still does not prefer a neighbour with Telegram; that gap is older.

## Composition

One route in src/server/routes.ts. The overview is in upgrades/side-effects/attention-post-without-telegram.eli16.md.

## Decision-point inventory

One existing decision changes: what happens when Telegram is missing. It stays a fixed check, without a model call.

## 1. Over-block

Nothing new is refused. The checks of the fields, of write admission and of the text now also run for an agent without Telegram; until now it was refused before them.

## 1b. Simplest robust route

Use the local list that GET and PATCH already serve. Keep.
Send the item to iMessage instead. Cut: it would add a new way to reach a person, and the reports only need the item kept.
Return a clearer 503. Cut: the item would still be lost.

## 2. Under-block

The fields conditionKey and sticky are checked but have no effect on the local list. An item raised again with the same id refreshes its row and opens it again, also after it was closed. With Telegram a closed item can stay closed; the local list has worked this way since it was built.

The local list keeps at most 200 rows. Closed rows go first, and open rows are never dropped, so a caller that always uses new ids lets the list grow.

## 3. Level-of-abstraction fit

The route already chooses where an item goes. The list itself does not change.

## Framework generality

The change is framework-agnostic. It launches and addresses no session.

## 4. Signal and authority

The item is information for the owner and gives no permission. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No new judgment by a model. The existing check of outgoing text runs first, as with Telegram.

## 5. Interactions

Items about conversations between agents still go to their own conversation when that part is running. With neither Telegram nor a local list the route still answers 503. The reviewer found one caller that depends on the answer, the watchdog script. It asks the first healthy neighbour agent to report a stopped agent and counts 201 as delivered. A neighbour without Telegram answered 503, so the script asked the same one again each round and the alert never arrived. Now the alert stands on that neighbour's list.

## 6. External surfaces

POST /attention answers 201 instead of 503 on an agent without Telegram. If the list cannot be written, it answers 500 and says so. The item appears in GET /attention and in the app. No message is sent.

## 7. Multi-machine posture

Unchanged. Each machine keeps its own local list, as before, and each row names its machine.

## 8. Rollback cost

Revert the commit. Rows already kept stay readable.

## Installed agents

The change is in the server program. The agent briefing already tells every agent to raise items with POST /attention, so its text and all migrations stay as they are.

## Conclusion

Tier 1. About fifteen lines, reversible with one revert.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry.

## Evidence pointers

tests/integration/attention-local-without-telegram.test.ts holds two new cases (kept once per id; a bad item is refused and a failed write is reported) and one more line for the 503 that stays. tests/e2e/locked-security-item-without-telegram.test.ts raises, reads and closes an item on a server started the ordinary way.

## Seen before

- **Searched:** the attention routes, the local list, their tests, the landing list and the open pull requests.
- **Found:** the local list, built for security items, and its use by GET and PATCH. No open pull request.
- **Differs:** the list was built for items the server raises itself, so POST was not connected.

## Constitution check

One run on this record on December 24, completed, 112 rules, two possible violations. No code was changed.

- **An Instar agent is always a multi-machine entity.** Named because each machine keeps its own local list. That list existed before and is not changed here. The change only stops items from being lost. Joining the lists of several machines without Telegram would be a separate change, and no report asks for it.
- **Judgment within floors.** Named because of the limit of 200 rows. It existed before, and it only removes closed rows. When more than 200 are open, all of them stay, so no item is refused.

## Second-pass review

**Reviewer:** Ladder Operations (echo-ladder-operations), who did not write the change

**Verdict:** PASS on the code, by reading (c0461937). The reviewer named the watchdog script, now in the summary and section 5, and the growth of open rows, now in section 2. No code changed after the reading. No type check or test by the reviewer.
