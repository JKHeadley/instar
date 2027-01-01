# A quick model looks first whether a long-running command is fine: side effects

**Change class:** capability — ladder: entry: monitoring.watchdog.jevFirst

Tier 1. Runtime file: src/monitoring/SessionWatchdog.ts, src/core/JevFirstDecision.ts, src/core/JevFirstPrompt.ts, src/core/devGatedFeatures.ts, src/data/feature-ladders.json, src/commands/server.ts. Test file: tests/unit/SessionWatchdog-pipeline.test.ts, tests/e2e/decision-quality-alive.test.ts.

- **Harm removed.** The large model is asked again and again about builds, tests and servers that are simply still running, and its answer is nearly always that they are fine. Seen on 31 December 2026 in the records of a running agent. That uses up allowance which other work needs.
- **Smallest change.** One short request goes before the first question to the large model. It uses the path, the key, the record and the figures that other quick first looks already have. Only a sure “it is fine” spares the large model the question.
- **Left out on purpose.** Between the two models, only the large one may call a command stuck, and its question does not change. The look at the time limit, the second look before an interruption, the rules for commands joined by a pipe and the emergency stop stay as they are. On ordinary agents nothing changes.
- **Over-block and under-block.** Over-block and under-block: whether a command is taken for stuck.
- **Failure.** Every failure of the quick look leads to the large model: no key, no answer, a damaged answer, a record that cannot be written. If the large model fails as well, only the time limit decides, as before.
- **Does the server wait?** A look waits one and a half seconds at most for the quick model, and then asks the large one as before. Nothing else waits for it.
- **Layer and authority.** The quick model can only put a look off until the time limit. It can stop nothing and interrupt nothing. The large model keeps the whole decision about “stuck”. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer looks at its own commands and keeps its own record. Nothing is copied between computers, and during an update an older version on another computer asks the large model as before.
- **External surfaces.** One optional switch. One more point in an existing read-only address. The command and the last part of the terminal go, with secrets taken out, to the outside service that other quick looks already use.
- **Rollback.** Setting monitoring.watchdog.jevFirst to false stops new quick looks at once. Reverting the commit removes the way. Nothing stored has to be changed.
- LIVE: on with the installation, on development agents only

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

## Framework generality

While an agent works, a guard looks at commands that run for longer than a few minutes and asks a large model whether the command is stuck or only slow. A stuck one is interrupted in the end, so that the agent can go on.
