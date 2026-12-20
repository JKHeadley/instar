# Six Switched-Off Message Delivery Tests Run Again

**Change class:** capability — ladder: not applicable: no config flag, six existing tests that were switched off run again

## What this is

Before the agent sends a Telegram message, it writes down what it is about to send. It gives each of those writes a short time limit, from a quarter of a second to just over a second. If no write finishes in time, the agent holds the message instead of sending it without a record. That is right for real use.

In September, six tests failed now and then on a busy computer. The disk was slow, the writes ran out of time, and the agent held the message, which is not what those tests were checking. The six were switched off until the tests could stop depending on disk speed.

## What changes

That repair was made on 13 November: the whole test suite now gives those writes 20 seconds, while the real agent keeps its short limits. Nobody switched the six tests back on. This change does.

Five of the six are the same as before. The sixth had fallen behind: the agent has since learned to refuse an update request that carries made-up author details, and the test still expected it to be accepted. It now checks that such a request is refused and that a normal one is still announced under the right name.

## What they check again

- A message sent from a browser is held when the sending rules are missing.
- A conversation that moved to another machine is not answered from the old one, and is answered again when it comes back.
- A changed reminder is not sent twice when the first one may have arrived.
- An update notice and a reply to another conversation carry the right author.
- A partly delivered forward is recorded as partly delivered.

## How to undo it

Revert the change.

## Seen before

- **Searched:** the tracked defect for these six tests, and later changes to the recording time limits.
- **Found:** two changes on 13 November that lifted the limits for every test.
- **Differs:** those changes did not touch the six switched-off tests.

## What to decide

No action is needed from the owner.
