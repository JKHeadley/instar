- **Harm:** a session answers another agent and must name the message it answers. If that message was delivered on the same machine, the server refused the right id, the newest id and no id at all. It accepted only an outdated one. An honest answer was impossible through the message tool. Seen on 25 December 2026 at 09:32 UTC (report 96d8146f).
- **Smallest change:** the check for the current message reads the thread log besides the inbox file. The later of the two counts. A message from the log counts only for the same thread and the same peer.
- **Left out on purpose:** what is written on delivery, the proof that a message is genuine, the rule of one answer per message, and threads without a message in the inbox file.

# Side-Effects Review — Group: the right answer to another agent is accepted

**Version / slug:** `group-right-answer-to-another-agent-is-accepted`

**Change class:** correction — corrects: observed: on 2026-12-25 a session could not answer another agent, because the current message id was refused and only an outdated one was accepted (report 96d8146f) — surface: src/server/routes.ts

## Summary of the change

The check for the current message of a conversation reads the thread log besides the inbox file. Tier 1, two runtime files.

## Composition

The single member is upgrades/side-effects/right-answer-to-another-agent-is-accepted.md, with its plain record upgrades/side-effects/right-answer-to-another-agent-is-accepted.eli16.md and its release fragment upgrades/next/right-answer-to-another-agent-is-accepted.md.

## Decision-point inventory

One changed: which message of a thread is the current one. The later of the inbox message and the last matching log message counts.

## 1. Over-block

An answer to an outdated inbox message is now refused when a newer local message is there. That is the purpose of the check. The right answer goes through.

## 2. Under-block

A message counts only for the same thread and the same peer. A foreign address, another name, an ambiguous name and an unknown name do not count; each has a case.

## 3. Level-of-abstraction fit

Simplest sound route: the next check already knows both places. The other way, writing local messages into the inbox file too, would reach further: the dashboard, the bridge to Telegram and the recovery after a stopped session read that file too, and each would have to be checked.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli sessions: they all send through the same route.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The reading and the writing of the shared conversation history are held together by a contract with a revision number. The checker of replies belongs to it, so its number rises from 6 to 7, in the contract file and in the comment line of each of the 13 linked files. In those files, apart from the ones named above, only that comment changes.

The proof that a message is genuine and the claim of one answer per message follow after this check and are unchanged. A refusal happens before the claim, so nothing stays locked.

## 6. External surfaces

POST /threadline/relay-send accepts the right id where it answered 400. No new text.

## 7. Multi-machine posture

Both places are read on the machine that holds the conversation, as before. The times compared are both the local times of receipt, never the clock of the sender. A send that another machine forwards goes through the same check.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The right answer goes through, and an outdated or foreign one is still refused. Report 96d8146f of 25 December 2026. In the records of one agent, 8 of 82 local messages carry only the name of the sender in the thread log, and 47 of 200 threads hold no full address of the peer. Both cases are covered.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; one refusal becomes correct.

## Evidence pointers

tests/integration/threadline-relay-send-priority.test.ts, and the report.

## Seen before

- **Searched:** the reports on refused answers, all users of the inbox file and of the thread log, and open changes that touch src/server/routes.ts.
- **Found:** the check right after this one already accepts a message from either place. Only the question which message is the current one still looked at the inbox file alone.
- **Differs:** the check for a genuine message stays as it is. This change concerns only which of the genuine messages is the current one.

## Constitution check

One completed run, 112 standards, one possible point. It is answered here; the code stays.

- **Is the log used before the sender is verified?** No. A message enters the log only after the door of its route: over the network the relay has verified the sender; on the same machine the sender must show the token of this agent, and the signed envelope where that is enforced. This check only narrows: it says which of the messages already admitted is the current one. The proof that the named message is a genuine one of this thread follows right after it, unchanged, and an answer needs both.
- **What stays possible.** A program on the same machine that holds the token can write into a thread, as before. The most it gains here is that its message counts as the current one. The answer still goes only to the agent it is addressed to.

## Second-pass review

**Reviewer:** Increasing Throughput, a separate session that did not write the change

**Verdict:** PASS on the code, on 25 December 2026, by reading, after two repair rounds.

1. First version: a thread whose binding holds only a name or a short form of the address had no peer to compare with, so every answer would have been refused. In the records of one agent this concerns 47 of 200 threads. The checked sender of the inbox message now says who the peer is.
2. First version: the check also applied to threads without any inbox message, where it never applied before. These threads now behave exactly as they did.
3. Second version: the route for local messages may write a name instead of the address into the log. In the same records this was so for 8 of 82 messages, among them the newest message of two threads. Such a message now counts if the name belongs to the peer without doubt.
4. The times compared are both local times of receipt. At equal times the log decides, because it keeps the order of arrival.
5. A refusal comes before the claim of the answer, so a wrong try locks nothing.
