- **Harm:** the large model is asked again and again about builds, tests and servers that are simply still running, and its answer is nearly always that they are fine. Seen on 31 December 2026 in the records of a running agent. That uses up allowance which other work needs.
- **Smallest change:** one short request goes before the first question to the large model. It uses the path, the key, the record and the figures that other quick first looks already have. Only a sure “it is fine” spares the large model the question.
- **Left out on purpose:** between the two models, only the large one may call a command stuck, and its question does not change. The look at the time limit, the second look before an interruption, the rules for commands joined by a pipe and the emergency stop stay as they are. On ordinary agents nothing changes.

# Side-Effects Review — Group: a quick model looks first whether a long-running command is fine

**Version / slug:** `group-quick-look-at-long-commands`

**Change class:** capability — ladder: entry: monitoring.watchdog.jevFirst

## Summary of the change

SessionWatchdog asks JevFirstDecision before the first question to the large model. The point sends three questions in one request: a choice between legitimate, stuck and cannot tell; whether the agent is held up; and whether the command waits for typing. The second is asked because the trial asked it, and it has no limit. JevFirstDecision can now hold a highest value for the second figure beside a choice; a missing figure never settles. A command called fine by the quick model is put into the list of undecided ones, which ends at the time limit. JevFirstPrompt.ts shares its set-up, so both looks use one path to the key, the record and the figures. server.ts builds it on development agents only.

## Composition

The single member is upgrades/side-effects/quick-look-at-long-commands.md, with its plain record upgrades/side-effects/quick-look-at-long-commands.eli16.md and its release fragment upgrades/next/quick-look-at-long-commands.md.

## Decision-point inventory

Whether the large model is asked now: not when the quick one is sure that the command is fine and the time limit is not reached. Whether a command is stuck: the large model, as before.

## 1. Over-block

None is added. The quick model cannot call a command stuck, so no command is interrupted that would not have been before.

## 2. Under-block

A command that hangs and that the quick model calls fine is found at the time limit, thirty minutes unless set otherwise, and not after a few minutes. Until then the agent can stand still.

## 3. Level-of-abstraction fit

Simplest sound route: the quick look stands right before the question it can spare, in the function that asks it, and uses the gateway that other quick looks use.

## Framework generality

While an agent works, a guard looks at commands that run for longer than a few minutes and asks a large model whether the command is stuck or only slow. A stuck one is interrupted in the end, so that the agent can go on.

## 4. Signal and authority

The quick model can only put a look off until the time limit. It can stop nothing and interrupt nothing. The large model keeps the whole decision about “stuck”. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

One judgment is added, by a small model: whether a command that runs long is surely fine. It can only spare or put off the question to the large model, which keeps the judgment about “stuck”. The time limit is the floor under both.

## 5. Interactions

The second look and a command past the time limit go to the large model directly. The emergency stop uses the same gateway and keeps its own two questions; its cases pass unchanged. The record of the large model is written as before.

## 6. External surfaces

One optional switch. One more point in an existing read-only address. The command and the last part of the terminal go, with secrets taken out, to the outside service that other quick looks already use.

## 7. Multi-machine posture

Each computer looks at its own commands and keeps its own record. Nothing is copied between computers, and during an update an older version on another computer asks the large model as before.

## 8. Rollback cost

Setting monitoring.watchdog.jevFirst to false stops new quick looks at once. Reverting the commit removes the way. Nothing stored has to be changed.

## Conclusion

The large model is spared the easy answers, and nothing can be interrupted on the word of the quick one. To be looked at after the installation: seven days later the session that proposed the change, which does not write its code, counts how often the quick look was enough, and how often the large model disagreed in the one in twenty. Any wrong “it is fine” on a command that really hung is named. The entry in the list of feature steps then keeps counting: wider use needs seven days, at least a hundred answers and none that was graded wrong, and a change of the code. GET /jev-first/summary shows the figures of the point watchdog-legitimate.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One request at most for one look at one command, without a second try. A command called fine is not asked about again until the time limit.

## Evidence pointers

tests/unit/SessionWatchdog-pipeline.test.ts, tests/e2e/decision-quality-alive.test.ts. To be looked at after the installation: seven days later the session that proposed the change, which does not write its code, counts how often the quick look was enough, and how often the large model disagreed in the one in twenty. Any wrong “it is fine” on a command that really hung is named. The entry in the list of feature steps then keeps counting: wider use needs seven days, at least a hundred answers and none that was graded wrong, and a change of the code. GET /jev-first/summary shows the figures of the point watchdog-legitimate.

## Seen before

- **The quick model is sure that the command is fine:** at least 0.9 for “legitimate”, and at most 0.35 that it waits for a person to type. Then the large model is not asked now.
- **Anything else:** unsure, “stuck”, “cannot tell”, a missing or odd figure, an error, no answer within one and a half seconds, or another version of the quick model. The large model is asked exactly as before, and its answer counts.
- **The quick model never says “stuck”** and never leads to an interruption.
- **Past the time limit, thirty minutes unless set otherwise:** the large model looks at the command itself, whatever the quick one said. The second look before an interruption is always made by the large model too.
- **About one in twenty** of the sure answers also goes to the large model, which then decides. Both answers are kept, so a wrong one can be counted.
- **What leaves the computer:** the command, how long it has run, and the last part of the terminal, with secrets taken out first. It is the same text the large model gets, and the quick one is asked whether it is enough to tell. They go to the outside service that the other quick looks already use. If the text cannot be cleaned, or is too long, it is not sent there and the large model is asked.
- **Limit:** in a trial with invented commands that hang, the quick model took a few of them for fine. Such a command is then found at the time limit and not after a few minutes. That is why the look at the time limit stays.
- **Limit:** where somebody has turned the time limit off, a command that the quick model called fine is not looked at again until it ends.
- **What the owner has to do:** nothing.

## Constitution check

One completed run on the record on 31 December 2026 at 10:07 Pacific in the evening, 113 standards, nine possible points, all answered here:

- **The limits of 0.9 and 0.35 (Judgment Within Floors):** they were fixed before the trial, and a looser pair had failed it. They hold nothing back. Below them the command is judged in full, by the large model, as before. A build at 0.89 is not stopped or slowed; it only costs the question it costs today.
- **One and a half seconds, one try, one version (Judgment Within Floors):** the same answer: a miss leads to the large model and to nothing else. Waiting longer or trying again would delay the look at a command that may hang. The limits were tried with one version, so another version has to be tried before it may decide.
- **One in twenty (Judgment Within Floors):** the sample is there to count wrong answers, not to catch each of them. The look at the time limit catches them. A suspicious command does not depend on the sample: whatever is not surely fine goes to the large model every time.
- **No further look where the time limit is turned off (Autonomous Throughput Floor):** right, and named as a limit. The time limit is thirty minutes by default. Who turns it off has chosen that running time alone never leads to a look, and the switch of this change brings back the earlier way for such an agent.
- **Text to an outside service (Purpose, least revelation):** it is the service that the other quick looks of this agent already use, and only where its owner has stored a key for it. Secrets are taken out first, and a text that cannot be cleaned does not go out. Without a key nothing is sent. The large model gets the same text today.
- **One look after seven days (Observability):** right that the record named only that one. The entry in the list of feature steps keeps measuring after it: the number of calls and the share of answers graded wrong. The record says so now.
- **No way from development agents to all agents (Maturation Path):** the way is in that same entry: seven days, at least a hundred answers, none graded wrong, then a change of the code for all agents. The record names it now.
- **The simplest way, and “no model call is added” (Simplest Robust Route):** the sentence was wrong, a leftover of the form, and is replaced. One small request is added and a large one is spared whenever its answer is sure. A fixed list of commands known to take long would be simpler, but it cannot tell a slow build from one that hangs, and that is the question here.
- **Only the last part of the terminal (Never Silently Cut the Data a Decision Depends On):** the large model decides on the same last part today. The quick one may answer that it is not enough to tell, and then the large one is asked. A command that is too long to be shown whole is judged by neither model, as before.

## Second-pass review

**Reviewer:** the session that tried the questions on records (echo-jev), not the author

**Verdict:** CODE PASS on December 31, 2026, read on da59aa9d2407d7a226f4c8057d81983ae90e2634; b5e3cc5f90d2a131ce37b6148ebc1ea2623e4a65 adds one comment and changes no program line, compared by program

1. The request built by the code equals the one that was tried: the same three questions, the same order of the answers, the same text and the same limits.
2. A missing or odd second figure never settles. The large model is asked.
3. In the trial with invented commands that hang, the quick model took a few for fine. So the reviewer made it a condition that the look at the time limit stays, and it does.
4. The emergency stop uses the same gateway and behaves as before.
5. This is a reading of code and meaning. The test runs are listed apart.

**Carried:** the same own lines stand on release 1.3.3119 as 6044eeeedb0224340d570c8b6d3dad2f16c70308, compared by program on December 31, 2026.
