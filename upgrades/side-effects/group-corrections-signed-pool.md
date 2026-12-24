The repair job for serious mistakes failed its gate 54 times in under four hours on 23 and 24 December, because two machines answered its reads with HTTP 403 and a third was never asked; its claim would have been refused the same way.
Send the list through the existing signed read, and the claim as one signed command that calls the other machine's own route.
Left out: other pool views, a retry, a shared token, a new setting and any change to the job or to the rules for a claim.

# Open correction cases of another machine are listed and claimed again

**Change class:** correction — corrects: observed: the repair job for open correction cases failed its gate 54 times in four hours because two machines refused its reads and claims with HTTP 403 and a third was left out — surface: corrections across machines

## Summary of the change

Tier 1. Three rows in the table of `pool-route-get` (the list, one case, its history) and one mesh command, `correction-write`, with four actions: check, claim, resume and failure-case. `src/core/correctionWrite.ts` answers it by calling this machine's own route on 127.0.0.1 with its own token. In `routes.ts` one helper sends both kinds, and falls back to the token only where no mesh is wired.

## Decision-point inventory

One moves: whether an address is approved for a token is now asked only when a token would be sent. Who may claim, how often, and with which version is decided where it was.

## 1. Over-block

A query for the list that does not fit the table is refused and not sent by token. The seven filters are passed on as typed, an empty one included, up to 200 characters.

## 1b. Simplest robust route

No setting shares a token between machines, and none should. Rows alone would show the cases but leave the claim refused.

## 2. Under-block

A single case above 4 MB cannot be read signed. The proxy allowed 16 MB before, to machines that refused the token anyway.

## 3. Level-of-abstraction fit

The command names a case and an action, not a path, so no other route can be reached through it.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the authority stays with the route of the machine that holds the case.

## 4b. Judgment-point check

No judgment by a model is added.

## 5. Interactions

A write is sent once. If the answer is lost, the caller is told to read again before trying again, as before. The replicated copy of a case is still shown when its machine does not answer.

## 6. External surfaces

None outside the owner's machines.

## 6b. Operator-surface quality

No text on a screen changes.

## 6c. Delight the user

Serious mistakes are followed up whichever machine they happened on.

## 7. Multi-machine posture

Only registered, active machines may send the command; it is signed and each message counts once. A machine that does not know it yet answers with a refusal, the case counts as not claimed, and no token is sent instead. The list works as soon as the other machine has the three rows.

## 8. Rollback cost

A revert. Nothing is stored.

## Self-action

The job and its limits are unchanged: at most three cases per run and a bounded number of attempts per case. No loop, timer or retry is added.

## Related work

`pool-route-get` brought the signed reads; the acknowledgement of disk notices is the same pattern for a write.

## Seen before

Yes, as a class: every pool view with a token was refused, and each was moved to the signed read as it was found. This one also had a write.

## Class-Closure Declaration

unbounded-self-action: closed by the existing limits per run and per case.

## Tests

Two real servers with different tokens: list, one case, history, reserve, check, begin, a second claim refused, an old version refused, an address not approved for tokens with and without the signed route, and a machine that does not know the command. The answering side refuses anything but the four writes. An e2e test is not added: the job's own lifecycle tests exist and run one machine.

The first pull request of this change, #5066, was red in its full run: the answer for an unapproved address passed the text of a caught error on, which `storage-error-response-ratchet.test.ts` forbids for every route file. The answer is now the fixed word `url-rejected`, the only one possible there, and a case holds it for the list and for one case.

## Second-pass review

**Reviewer:** Echo's session for increasing throughput, not the author, which moved the other pool lists to the signed read. It passed the code and found no path left on which a token could go to an address that is not approved. It noted that a machine with older software and a lost answer give the same advice, to read again before a retry; that is right for a claim, only less exact.

## Constitution check

One run at 01:26 Pacific on 24 December on the side-effects record, 111 standards, one advisory finding, no change.

- **"Rule 57: Judgment Within Floors", fixed limits:** three cases per run and the attempts per case are older and unchanged. The 4 MB for one signed answer is the limit of the signed read every pool view uses; it bounds memory on both machines. The filters are words, dates and numbers, far below 200 characters.
