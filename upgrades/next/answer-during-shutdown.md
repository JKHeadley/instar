<!-- bump: patch -->
## What Changed

`POST /telegram/reply/:topicId` answered 409 "held, not retryable" when the bot's registration was already gone during a shutdown, although nothing had been prepared, stored or sent. It now answers 503 with the body `unregistered-credential-owner`, `retryable: true`, but only when this reply has begun no operation at all. `telegram-reply.sh` queues a 503 as before, and the recovery after the start accepts exactly this body as proof that nothing went out. The same refusal after a first operation, an uncertain outcome and every other hold keep their 409.

## What to Tell Your User

An answer your agent writes while its server restarts now reaches you after the restart.

## Summary of New Capabilities

An answer refused during a server shutdown is queued and sent once after the restart.

## Evidence

- Without the change, the cases for the new behaviour fail, each at its own assertion: the real runtime closes before the first send and the answer goes out exactly once after the restart; the text and the number of the answer are free for the queue's try; the script saves the refusal with a proof that survives its own writing.
- The cases that hold the limits pass before and after the change: an answer of which one part went out, an operation that exists, an uncertain outcome, any other hold, and a message record that is not running all keep their careful answer.
- With the change, the edited test files and the tests that use the reply route are green on Linux (907 files, 27,471 cases) and on a Mac (36 files, 650 cases). Another 11 files run in the joined run.
- The types of the whole program are green.
