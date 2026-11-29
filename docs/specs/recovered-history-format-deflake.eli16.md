# A Telegram Test That Sometimes Failed for No Reason — Plain-English Overview

> The one-line version: one test of how held Telegram messages are recovered failed now and then on a busy test machine, failing other people's unrelated changes; it now waits for the result instead of trusting one exact moment.

## What was wrong

When Telegram can't take a message yet, the agent holds it and tries again later. A test checks that a held message is sent exactly once when it's retried, with its formatting intact. The test waited until the retry time plus a hundredth of a second, then asked the agent to recover held messages, and expected the answer "one recovered".

But the agent also runs its own recovery in the background. If the test's request arrived while a background pass was running, the agent correctly answered "nothing done by this request", because the other pass was doing the work. On a busy machine that happened sometimes, and the test failed even though everything worked. It failed an unrelated change in the test queue this morning.

## What changes

The test now waits for the outcome: it keeps asking, with a deadline, until the held message has actually been sent once by whichever recovery pass. Before checking that nothing is left, it waits until no background pass is running. It still checks everything it checked before: the message went out exactly once, as formatted HTML, and was recorded once in the history.

## What does not change

Only the test changes. The agent's own behaviour is untouched.
