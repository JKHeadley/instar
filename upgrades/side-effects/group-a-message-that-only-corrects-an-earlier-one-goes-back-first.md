- **Harm:** the check let messages through whose only point was to take back or correct what the agent had said shortly before. Seen on 28 December 2026: several of them reached one person within minutes. Each one asks the reader to throw away something they have just read. The check also let through a result while the same message said that the result was still being checked.
- **Smallest change:** one more rule in the text of an existing check and one fixed sentence for the agent. No new call, address, setting or stored value.
- **Left out on purpose:** every other rule of the check, what it blocks for good, and what happens when the check itself gives no answer. The question is asked only where a writer can answer: for the reply of a session in Telegram, in the app and in Slack. Messages of jobs and scripts, automatic second sendings, notices of the server itself and the update announcement are not asked, because a message held there would be lost. The lighter model is never asked it.

# Side-Effects Review — Group: a message that only corrects an earlier one goes back to the agent first

**Version / slug:** `group-a-message-that-only-corrects-an-earlier-one-goes-back-first`

**Change class:** capability — ladder: not applicable: one more hint of a check that is already live, the agent can always send the message unchanged with a reason, so nothing is lost and there is no stage to climb

## Summary of the change

MessagingToneGate asks the stronger model one more question in the same call and knows its answer as a hint that can be overridden. For this rule the address for replies puts one fixed sentence in place of the suggestion of the model, so that a model never proposes to send a better correction.

## Composition

The single member is upgrades/side-effects/a-message-that-only-corrects-an-earlier-one-goes-back-first.md, with its plain record upgrades/side-effects/a-message-that-only-corrects-an-earlier-one-goes-back-first.eli16.md and its release fragment upgrades/next/a-message-that-only-corrects-an-earlier-one-goes-back-first.md.

## Decision-point inventory

One: whether the point of a message is to correct an earlier one. A model judges that by meaning, without a list of words. The agent has the last word.

## 1. Over-block

An ordinary message can be held although it corrects nothing: in the trial 2 of 117. Of 63 protected messages, each checked twice, this rule held one warning, once; another was held once because no model gave a usable answer. Of 52 further corrections, each checked twice, it held 95 of 104; for the other nine the stronger model took too long. None of them is lost. The agent reads the hint and sends it unchanged with a reason.

## 2. Under-block

Some corrections still get through: 11 of 49 in the trial, 9 of them because the stronger model took longer than ten seconds. All of them get through when the stronger model gives no answer in time or an agent has only the lighter one. When the stronger model does not answer within ten seconds, the light model judges the message and does not ask about corrections. This happens more often on a fully loaded computer, so a correction can then go out unasked. A message that brings other news first and corrects something on the way is meant to get through. The question is asked for the reply of a session in Telegram, in the app and in Slack. Not asked: jobs, scripts, resends, server notices, the update announcement, WhatsApp and iMessage. A script outside the job runner that posts to the Telegram address without any mark counts as a session there; it gets the hint as its answer, as with every other hint today.

## 3. Level-of-abstraction fit

Simplest sound route: the one check that all messages of an agent to a person pass, so no session needs to remember the rule.

## Framework generality

Before a message of an agent reaches a person, one check reads it. The check already hands some messages back with a hint. The agent can change such a message, or send it unchanged with a reason. The check is the same for every program that runs a session.

## 4. Signal and authority

A hint, not a block. The agent can send the message unchanged with a reason, and that reason is recorded as for the other hints. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

A model judges by meaning whether a message only corrects an earlier one, inside the call that reads the message anyway. Only the stronger model is asked. No call is added. The judgment is a hint, and the agent can override it with a reason.

## 5. Interactions

An answer of the check names one rule. If the lighter model were asked and its answer then dropped, another fault of the same message would stay unnamed; so it is not asked. The record of each decision shows by its own mark whether the question was asked, so the two kinds are never counted together. The record of the stronger check already says whether it answered or the lighter one did; the second kind is exactly the messages checked without this question. Where the stronger check is off, this rule does nothing and nothing is counted. The instruction for agents says the same in their own text and comes with another change. The hint about claims on past work stays as it is; each message gets at most one rule named.

## 6. External surfaces

The check in front of every message of an agent to a person, and the hint the agent gets back. The address and the fields of the answer stay the same.

## 7. Multi-machine posture

Each machine checks the messages it sends itself. Nothing new is sent between machines. An older machine goes on sending such messages until it has this version. The same is true of an agent whose check has only the lighter model: there the rule stands in the instruction for agents, not in the check.

## 8. Rollback cost

Reverting the commit takes the question and the sentence away. Nothing is stored, so nothing is left over.

## Conclusion

A correction costs the reader more than it gives, unless they would act on the mistake. So the question about that harm comes before sending. To be looked at after the installation: another session counts every day how many messages to a person only correct an earlier one, in the same way as before. The aim is none, except where a person would have come to harm. It also reads the messages that were handed back and counts the ordinary ones among them; more than one in twenty is the point at which the words are looked at again, case by case.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. A message that comes back is not sent again by itself. The agent decides once: leave it out, or send it with a reason. Nothing repeats.

## Evidence pointers

tests/unit/history-scope-advisory.test.ts, tests/unit/messaging-tone-gate-b21.test.ts, tests/integration/telegram-reply-history-scope.test.ts, tests/e2e/history-scope-advisory-alive.test.ts, tests/integration/mobile-native-conversations.test.ts. To be looked at after the installation: another session counts every day how many messages to a person only correct an earlier one, in the same way as before. The aim is none, except where a person would have come to harm. It also reads the messages that were handed back and counts the ordinary ones among them; more than one in twenty is the point at which the words are looked at again, case by case.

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

## Second-pass review

**Reviewer:** echo-no-security-stalls, not the author
**Verdict:** CODE PASS on 28 December 2026, by reading; read on b085e8855af437e39014b634969cd7cf5863834e

- It is one more question in the call that exists; no call is added, and nothing can be lost: the agent sends the message unchanged with a reason.
- Every route that asks the check was read: a session is asked in Telegram, in the app and in Slack; whoever could not answer is not asked.
- A gap was found and closed: a warning that another rule holds next is not asked about corrections again. The memory hangs on the conversation and the exact text and ends after ten minutes.
- The second half, that a warning is never lost, was written by echo-constitutional-alignment; the meaning and the trial of the words on real messages were done there too. echo-instar-benchmark measured the words.

Laid on the sealed form of the change it stands on, as 5dc9a747760aa7988901dc5508a39e2e0fca852b: all 240 added and removed lines equal those that were read, compared by program. The line that names the component of the stronger call belongs to that other change and stays.

Laid once more on 29 December 2026, as bfeaf8572e92472295fda539152008ca078635e9, and compared by program: the lines of the program are the same. New is one case for a session in the app, with the invented words of the other cases. echo-constitutional-alignment read the new head: the meaning is unchanged.

Laid on the landed form of the change it stands on, as c0c43412987818e3305d5c64656f5d8e0d1319b8: every added and removed line equals bfeaf8572e92472295fda539152008ca078635e9, compared by program.
Repairs: none known
