# Remote desktop says "replay" when that is why it was refused — plain overview

## What this is

Requests between our machines carry a number that only goes up, and a machine refuses a request whose number is not higher than the last one it accepted (and also one that is too old or reuses a one-time value), to protect against old requests being replayed. When requests arrive out of order, a perfectly good request can be refused this way. Remote desktop used to show the same message for this as for a real permission refusal: "Remote desktop request was refused by the target." On 2026-11-29 that sent people looking for a permission problem for about an hour.

## What changes

- When a session is being opened, or a remote machine's locked-screen settings are being changed, and the other machine's final answer is its anti-replay refusal (a signed sequence refusal may first get one automatic retry, when that is allowed; other refusals get none), the message now says so and suggests trying again. It names the check that answered; it does not promise that nothing else would have failed.
- Every other refusal shows the same message as before, and the later steps of a session (status, resume, ticket) keep their own fixed messages.
- Only a fixed sentence is shown; nothing the other machine wrote reaches the screen.

## Safeguards

Nothing about who may connect changes, and the request fails in exactly the same cases. Rolling back is a plain revert.
