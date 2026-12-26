# A slow machine no longer holds the start of the server: side effects

**Change class:** correction — corrects: observed: on 25 December 2026 the start of the server took 102 seconds, 51 of them at one line that waits until the slowest other machine has answered and been read; an hour before, 6 of 48 seconds — surface: start of the server with more than one machine

Tier 1. Runtime file: src/commands/server.ts, src/core/MachineIdentityActivationGate.ts. Test file: tests/unit/MachineIdentityActivationGate.test.ts, tests/e2e/machine-identity-activation-boot-order.test.ts, tests/unit/peer-presence-wiring.test.ts, tests/unit/machine-self-assertion-production-wiring.test.ts.

- **Harm removed.** When the server starts, it asks the other machines whether they are there and then copies from each what it has missed. The start waited until the slowest one was done. On 25 December 2026 this one line took 51 of 102 seconds, an hour before 6 of 48. Messages wait during that time.
- **Smallest change.** The start waits at most three seconds at this line. The question to the other machines goes on beside it, and its answer counts whenever it comes. An error that comes later is written to the log, with the same words as the one of the repeated question.
- **Left out on purpose.** The question itself, what is copied, the repetition every 30 seconds, the rule that decides whether machine keys may change, who may answer a message, and all other steps of the start.
- **Over-block and under-block.** Over-block: none, nothing is refused that was allowed before. Under-block: after three seconds the start goes on with what it knows. What needs the answer of all machines, the change of machine keys, stays closed until it is there.
- **Failure.** If no machine ever answers, the start goes on after three seconds and says so in one line of the log. An error within the three seconds stops this part of the start as before. A later one is written to the log; the question is asked again 30 seconds after the start.
- **Does the server wait?** The start waits at most three seconds for the other machines, where it had no limit before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** What a machine has not told yet counts as not known. Each machine is first asked "are you there", with a limit of five seconds, and that answer is recorded at once. Copying what was missed comes after it and is the long part. So a machine that takes long to copy is still known as present after its first answer.

Can a message come before that first answer? Not in the starts that were measured. The server takes messages only once it is listening, and on 25 December 2026 that was 7.6 and 9.2 seconds after this line in two starts. The first answer, or its failure, is there after five seconds, which is two seconds after the wait ends. This is a measurement, not a proof that it can never happen.

If it did happen, the message would wait in the lasting queue, because the record of who holds the conversation is not given away. With the pool paired but not yet switched on, a conversation whose holder does not answer is taken over here. Both are what happens today with a machine that does not answer.

A conversation that moved to another machine while this server was down is protected as before. Only the machine that leads may order a move or pass a message on (src/core/MeshRpc.ts, the answer "not-router"). Before a planned stop the lead is renewed for up to 233 seconds, and after the start it is confirmed by another machine before it is used. A move under way stays "transferring", and its messages wait (src/core/SessionRouter.ts).
- **External surfaces.** No route, no field, no stored value. One new line in the log when the start goes on without an answer. In a team it makes no difference which member the agent works for: the start is the same for all.
- **Rollback.** Revert the commit. Nothing is stored differently.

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

## Framework generality

No difference between claude-code, codex-cli and gemini-cli: this is the start of the server, before any session is involved.
