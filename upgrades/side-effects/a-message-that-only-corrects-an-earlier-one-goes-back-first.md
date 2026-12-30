# A message that only corrects an earlier one goes back to the agent first: side effects

**Change class:** capability — ladder: not applicable: one more hint of a check that is already live, the agent can always send the message unchanged with a reason, so nothing is lost and there is no stage to climb

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/server/routes.ts. Test file: tests/unit/history-scope-advisory.test.ts, tests/unit/messaging-tone-gate-b21.test.ts, tests/integration/telegram-reply-history-scope.test.ts, tests/e2e/history-scope-advisory-alive.test.ts, tests/integration/mobile-native-conversations.test.ts.

- **Harm removed.** The check let messages through whose only point was to take back or correct what the agent had said shortly before. Seen on 28 December 2026: several of them reached one person within minutes. Each one asks the reader to throw away something they have just read. The check also let through a result while the same message said that the result was still being checked.
- **Smallest change.** One more rule in the text of an existing check and one fixed sentence for the agent. No new call, address, setting or stored value.
- **Left out on purpose.** Every other rule of the check, what it blocks for good, and what happens when the check itself gives no answer. The question is asked only where a writer can answer: for the reply of a session in Telegram, in the app and in Slack. Messages of jobs and scripts, automatic second sendings, notices of the server itself and the update announcement are not asked, because a message held there would be lost. The lighter model is never asked it.
- **Over-block and under-block.** Over-block and under-block: which messages come back.
- **Failure.** If the stronger model gives no answer, the lighter one judges the message without this rule, as today. If a rule that blocks for good applies as well, that rule is named and not this one.
- **Does the server wait?** Nobody waits longer. The rule is part of the question that the check asks the stronger model anyway. No call is added.
- **Layer and authority.** A hint, not a block. The agent can send the message unchanged with a reason, and that reason is recorded as for the other hints. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine checks the messages it sends itself. Nothing new is sent between machines. An older machine goes on sending such messages until it has this version. The same is true of an agent whose check has only the lighter model: there the rule stands in the instruction for agents, not in the check.
- **External surfaces.** The check in front of every message of an agent to a person, and the hint the agent gets back. The address and the fields of the answer stay the same.
- **Rollback.** Reverting the commit takes the question and the sentence away. Nothing is stored, so nothing is left over.
- LIVE: on with the installation

## Seen before

- **What a person sees:** fewer messages that say “Correction: …”. The right fact stands in the next ordinary message.
- **What the agent sees:** its message comes back, not sent, with one fixed text: if the person could come to harm or act on the wrong fact before the next message, send it again now, unchanged, with that as the reason. If not, it leaves the message out and repairs the fact where it stands.
- **A result that is still being checked** comes back too. The agent finishes the check and then sends the result once.
- **What is meant to pass:** an answer to a person who asked, a correction for somebody who is deciding on the wrong fact, a corrected question, a warning, and ordinary news.
- **When only the lighter model answers,** the rule is not asked, so such a message goes out as it does today. That model held real warnings in the trials.
- **If there is harm,** the agent sends the message unchanged and names that harm. This question is then not asked again about this text for ten minutes, also when another rule holds it in between; the other rules still look, passwords above all.
- **What the owner has to do:** nothing.

## Constitution check

The check was completed in one run on this record on 28 December 2026, against 113 standards. The run named five points; all are answered here.

- **Correcting wrong claims promptly.** The mistake is repaired at once, in the place where it stands. What waits is only the message about it, and only when the person cannot come to harm before the next ordinary one. This is our own judgment from the cases that were seen: a chain of corrections costs the reader more attention than it saves. Whoever asks gets an honest answer at once, and whoever is deciding on the wrong fact is told at once. Both stand in the rule.
- **One rule for each message.** The check has always named one rule, and its answer has one place for it. This rule covers both cases itself, the correction and the result that is still being checked, and the fixed sentence tells the agent what to do in either. An agent that changes the message sends it through the same check again, so a second point is found then.
- **The ladder of a new capability.** The hint changes nothing by itself: it deletes nothing, sends nothing and costs nothing, and the agent can go past it with one reason. A stage in which it is only counted would let through the messages it is there for. Instead the words were tried before the release on fixed cases, the lighter model was left out because it held real warnings, and after the installation another session counts every day what is handed back.
- **The limit of one in twenty.** It is a bar we chose, not a measured one, and nothing happens by itself when it is passed. It is the point at which a session looks at the handed back messages again, one by one, and weighs how much each hint cost and what it prevented. Changed: the text now says so.
- **Whose view it is that a correction can wait.** The record named the readers without a source. Changed: it now says that this is our own judgment, drawn from the cases that were seen.

## Framework generality

Before a message of an agent reaches a person, one check reads it. The check already hands some messages back with a hint. The agent can change such a message, or send it unchanged with a reason. The check is the same for every program that runs a session.
