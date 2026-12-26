- **Harm:** when the server starts, it asks the other machines whether they are there and then copies from each what it has missed. The start waited until the slowest one was done. On 25 December 2026 this one line took 51 of 102 seconds, an hour before 6 of 48. Messages wait during that time.
- **Smallest change:** the start waits at most three seconds at this line. The question to the other machines goes on beside it, and its answer counts whenever it comes. An error that comes later is written to the log, with the same words as the one of the repeated question.
- **Left out on purpose:** the question itself, what is copied, the repetition every 30 seconds, the rule that decides whether machine keys may change, who may answer a message, and all other steps of the start.

# Side-Effects Review — Group: a slow machine no longer holds the start of the server

**Version / slug:** `group-a-slow-machine-does-not-hold-the-start`

**Change class:** correction — corrects: observed: on 25 December 2026 the start of the server took 102 seconds, 51 of them at one line that waits until the slowest other machine has answered and been read; an hour before, 6 of 48 seconds — surface: start of the server with more than one machine

## Summary of the change

waitForActivationAtStart waits for the first activation, but never longer than three seconds; server.ts uses it at the one line that waited without a limit. Tier 1, the lightest of the review levels: one time limit, undone by a revert.

## Composition

The single member is upgrades/side-effects/a-slow-machine-does-not-hold-the-start.md, with its plain record upgrades/side-effects/a-slow-machine-does-not-hold-the-start.eli16.md and its release fragment upgrades/next/a-slow-machine-does-not-hold-the-start.md.

## Decision-point inventory

One, a fixed limit: three seconds. It does not decide anything about a machine; it only ends the waiting. The permission to change machine keys is still decided by the same rule, from the answers of all machines.

## 1. Over-block

None. The permission to change machine keys may be given later than the end of the start; until then it stays closed, as it does today while a machine is missing.

## 2. Under-block

A machine whose first answer takes more than three seconds is unknown until then, for two seconds at most. The server is not listening yet at that time; the measured times stand under machines.

## 3. Level-of-abstraction fit

Simplest sound route: the one line of the start that waited. The question, the rule for the permission and the repetition are untouched.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: this is the start of the server, before any session is involved.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The repetition every 30 seconds uses the same question. If the first one is still running, it joins it and does not start another. If that one then fails, the error is written twice, once for the start and once for the repetition.

## 6. External surfaces

No route, no field, no stored value. One new line in the log when the start goes on without an answer. In a team it makes no difference which member the agent works for: the start is the same for all.

## 7. Multi-machine posture

What a machine has not told yet counts as not known. Each machine is first asked "are you there", with a limit of five seconds, and that answer is recorded at once. Copying what was missed comes after it and is the long part. So a machine that takes long to copy is still known as present after its first answer.

Can a message come before that first answer? Not in the starts that were measured. The server takes messages only once it is listening, and on 25 December 2026 that was 7.6 and 9.2 seconds after this line in two starts. The first answer, or its failure, is there after five seconds, which is two seconds after the wait ends. This is a measurement, not a proof that it can never happen.

If it did happen, the message would wait in the lasting queue, because the record of who holds the conversation is not given away. With the pool paired but not yet switched on, a conversation whose holder does not answer is taken over here. Both are what happens today with a machine that does not answer.

A conversation that moved to another machine while this server was down is protected as before. Only the machine that leads may order a move or pass a message on (src/core/MeshRpc.ts, the answer "not-router"). Before a planned stop the lead is renewed for up to 233 seconds, and after the start it is confirmed by another machine before it is used. A move under way stays "transferring", and its messages wait (src/core/SessionRouter.ts).

## 8. Rollback cost

Revert the commit. Nothing is stored differently.

## Conclusion

The start no longer depends on the slowest other machine. What that machine says still counts, and nothing that needs its answer is opened before it is there. Before, on 25 December 2026: from the start to the first healthy answer 106, 88, 68, 45 and 113 seconds in five starts; this line alone 20.7, 15.9, 16.4, 5.0, 6.4, 6.1 and 51.0 seconds in the last seven starts; from this line to the listening server 7.6 and 9.2 seconds in two starts. After the installation the same times are read again with the same tool by Safe Build. Tried with plain made-up machines on the same day: with one that never answers the wait ended after 3,001 milliseconds.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No loop and no retry is added. The timer is cleared as soon as the answer is there.

## Evidence pointers

tests/unit/MachineIdentityActivationGate.test.ts, tests/e2e/machine-identity-activation-boot-order.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/unit/machine-self-assertion-production-wiring.test.ts. Before, on 25 December 2026: from the start to the first healthy answer 106, 88, 68, 45 and 113 seconds in five starts; this line alone 20.7, 15.9, 16.4, 5.0, 6.4, 6.1 and 51.0 seconds in the last seven starts; from this line to the listening server 7.6 and 9.2 seconds in two starts. After the installation the same times are read again with the same tool by Safe Build. Tried with plain made-up machines on the same day: with one that never answers the wait ended after 3,001 milliseconds.

## Seen before

- **Searched:** every reader of what this question brings, between this line and the end of the start; every place that waits for the permission; the guard for a conversation that moved; the tests that name the line; open pull requests and waiting changes.
- **Found:** a second question is never started while the first one runs, and the repetition every 30 seconds already carries out all steps again, so nothing is lost for good or done twice. The start asks for the permission itself at the two later places that need it. For the root key the question and the hand-over lie in one stretch. For the acknowledgement of a key change an import lies between them: if the late answer comes exactly there, that first step is left out, and its own timer does it within 30 seconds, because it asks for the permission itself.
- **Found:** the guard for a conversation that moved while the server was down exists already, so nothing is added for it. See below under machines.
- **Set aside:** dropping the wait entirely. A quick machine answers within the three seconds, so in the usual case everything is as before.
- **Differs:** the change that let the health answer come early in the start. That one answers while the start runs; this one makes the start shorter.

## Constitution check

Two completed runs on 25 December 2026, 112 standards each. The first named three possible points; one of them was taken up in the text by a measurement. The points and the answers:

- **Why exactly three seconds?** A machine that answers normally does so well within it. The number decides nothing about a machine: whoever needs four seconds is taken in after four seconds, only the start does not stand still for it. It is one named constant.
- **Can a conversation be taken over here while its holder is still answering?** The server would have to take a message within two seconds after the wait. It is not listening then: 7.6 and 9.2 seconds passed between this line and the listening server in two measured starts, which is a measurement and not a proof. After the holder's first answer everything is as before.
- **Is it proven that nothing opens too early?** What needs the answer of all machines, the change of machine keys, stays closed until it is there; a case with a real port shows it. For messages the measured times stand in the text.

## Second-pass review

**Reviewer:** echo-ladder-operations (code), echo-identity-and-security-levels (the permission to change machine keys), both not the author
**Verdict:** PASS on the code

- Operations read head e41e45f9 on 25 December 2026, 22:56 Pacific: both source files, the server from the question to its repetition, every use of the permission up to the end of the start, and the tests. One sentence about the order at the start was made more exact on its word.
- Identity read the permission on the same head: it starts closed and is set only by the answer of the rule. The end of the wait gives no permission and does not stop the question.
