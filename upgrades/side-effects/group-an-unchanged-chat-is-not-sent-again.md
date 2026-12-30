# Side-Effects Review — An unchanged chat is not sent again

**Version / slug:** `group-an-unchanged-chat-is-not-sent-again`

**Change class:** correction — corrects: observed: on 29 December 2026 a quiet chat was sent whole at five of five looks four seconds apart, because a clock time in it had moved — surface: the chat list and the messages of a chat in the phone app and on the web

## Three questions

1. **Harm removed, and how often:** while one computer of an agent is silent, the chat list and every open chat are sent whole again each time an app asks, although nothing is new. Of five looks four seconds apart, a quiet chat changed all five times: only in the time at which the kept messages of the silent computer were read, and in the time it was last seen. On a phone without Wi-Fi that uses up the data allowance.
2. **Smallest change:** one function makes the ETag of these three answers while a computer is missing, and leaves those two times out of it. The answer itself is the same.
3. **Left out on purpose:** a silent computer that goes from still answering to failed and back still counts as a change. The work board has a time of its own that moves; it is another route and stays as it is.

## What is known and what is inferred

- Known: after a 304 an app keeps the times of its last whole answer. They can look older than they are, never fresher.
- Known: an app that asks with "Cache-Control: no-cache" gets the whole answer, as before.
- Known: while a computer is missing the answer is written out twice, once for the ETag.
- Known: when a later page of the chat list is the first one asked after a server start, it comes in full once.

## What changes

- `src/server/conversationPeerPages.ts`: the function that makes the ETag and sends the answer.
- `src/server/routes.ts` and `src/server/mobileConversationRoutes.ts`: the topic list, the messages of a chat and the conversation list use it.
- Cases in `tests/integration/telegram-reads-silent-machine.test.ts`, `tests/e2e/verified-topic-names-lifecycle.test.ts` and `tests/e2e/conversation-list-pins-alive.test.ts`.

## 1. Over-block

None: nothing is refused.

## 2. Under-block

An app that keeps its last answer sees the time of a silent computer move only together with something new.

## 3. Level-of-abstraction fit

At the place that knows which computers are missing, for the three answers that carry these times.

## 4. Signal vs authority compliance

No permission is touched. The ETag is made after the rows were chosen for this reader, from what this reader gets.

## 4b. Judgment-point check

No judgment is made. Two named times are left out; everything else in the answer counts.

## 5. Interactions

The ETag is a weak one, so the answer is still sent packed. With every computer present the ETag is made as before.

## 6. External surfaces

An app that sends the ETag of its last answer back gets an empty 304 more often. An app that does not send it sees no difference.

## 6b. Operator-surface quality

Nothing to do and nothing to set.

## 6c. Delight the user

A quiet chat stays quiet: it no longer loads again and again while one computer is away.

## Self-action
It does nothing by itself; it answers a request.

## Simplest robust route
simplestRobustRoute: Required outcome: nothing new, nothing sent. Failure prevented: whole answers for a moved clock time. Ruled out: taking the times out of the answer, because apps show them. Guard: cases for the same rows, a new message, a computer that drops out or comes back, rows kept for the first time, another reader.

## 7. Multi-machine posture
machine-local BY DESIGN: This is about answers over all computers of an agent. Which of them is missing, and whether its rows are there, still changes the ETag. Another computer that answers the same question makes its own.

## Team posture
Who may see: unchanged; two readers who get different rows get different ETags. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** the kept rows of silent computers, ETags and repeated loading of chats in the landed changes of November and December 2026
- **Found:** the change that shows kept rows at once while a computer is silent, and the one that packs large answers
- **Differs:** the first brought the time of the kept rows into the answer, the second made each answer smaller. Neither stops an answer that says the same

## Constitution check

The check completed twice on 29 December 2026. At 15:29 the text still held the answers of another change by mistake, and its one remark (one start per incident) is about that other change. At 15:30 it read this text and made one remark. The program was not changed.
(1) Each machine makes its own ETag, and the paper does not say why it cannot be one for all. ANSWER: an ETag belongs to one answer of one address. It is made from the rows that this machine gives this reader, and each machine sees another one as silent, so two answers can rightly differ. If two machines give the same answer, they make the same ETag, because the same rule runs on both and it uses nothing of the machine itself. Nothing is stored that could be shared, and an app that changes the machine gets at worst one whole answer.

## Second-pass review

**Reviewer:** App Performance (non-author, who found the fault) read the change on 29 December 2026: PASS. Read were the function, its three places, the packing of answers (a weak ETag is packed, a strong one is not) and the cases. The ETag is made from the reader's own whole answer, and the older times look only older. The reader also tried the rule on real answers: 3 changes in 10 looks at a quiet chat instead of 9.
The same reader read the two places again after the list of chats had got a mark in its cursor: PASS. The mark is made from the content alone, so an unchanged page keeps its ETag, and the page is entered before the answer 304.
