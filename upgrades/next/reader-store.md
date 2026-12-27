# A message that waits for a Codex conversation is not lost and not called delivered

## What Changed

Before: it was closed and its sender had been answered "delivered". After: a message of the last 15 minutes is typed after the start, once, in its order. An older one, or one whose conversation has ended, is closed: marked as failed with the reason, and a person gets one line.

## What to Tell Your User

A message to one of my Codex conversations that has to wait is kept until it can be typed, and as long as it only waits I no longer call it delivered.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-27 the reader that delivers messages to Codex conversations was switched on. Every look first read a table full of finished records of three weeks, so most looks ran out of time before they had read anything. Messages waited, their senders were answered "delivered", and switching the reader off three minutes later closed them untyped. tests/unit/codex-delivery-records-cleanup.test.ts: old finished records are gone before the first look, recent and waiting ones stay; a clean-up cut off in the middle is finished at the next start; a failing clean-up stops no look. tests/unit/codex-reader-switch-off.test.ts: three waiting messages are typed once, oldest first, also when the server stopped before; one whose session ended is closed and handed on; a stop in the middle types nothing twice and is reported. tests/unit/queued-not-typed-label-cmt2795.test.ts and tests/e2e/messages-send-cross-machine-alive.test.ts: the sender is answered "queued" over the real route. tests/integration/orders-routes.test.ts: an order letter that waits in the line is followed by no second message. On the code before this change exactly the 10 new cases fail and the older cases of the same five files pass: 3 because the new function does not exist there, 7 on what they check. Without the one word that counts an order in a waiting letter as told, exactly one case fails: a second message about the same order follows. With the change, joined with main of 2026-12-27, all pass: the five changed test files 51 of 51, the ratchets with silent fallbacks and fixed waits 155 of 155, and altogether 243 test files with 4349 of 4353. The 4 others did not run: three need a speech program that is not installed on that machine, one is switched off in the repository. Types of the whole program are green, and all 58 lint steps passed.

Measured on a copy of a real store: the questions of one look took 74 thousandths of a second in the middle and 744 at most before the clean-up, 0.2 and 1.3 after it; the limit is 25. The whole clean-up took 1.3 seconds. A trial on that copy ended the server hard twice while messages waited and then switched the reader off. Before the change 3 of 23 messages were typed and 20 were lost; after it all 19 were typed, each once and in its order. The window of the conversation was a stand-in; the store, the queue and the reader were the real program. The reader itself is switched on again only after a trial on that copy, with a restart in the middle; that is a separate step.
