- **Harm:** a development agent asks a model whether a message holds a request, what was promised, how far a request is, which one matters most and which two are the same. The decision log kept nothing of these questions or answers. When such an answer was wrong, nobody could look at what the model had been shown, and nobody could say how often it is right.
- **Smallest change:** the five kinds of questions now leave their masked text and the whole masked answer in the local decision log, as three other checks do already.
- **Left out on purpose:** the questions themselves, the models, the budget and every decision stay as they are. The choice of screens uses the same queue and is not recorded. On an agent that is not a development agent nothing is kept.

# Side-Effects Review — Group: a development agent keeps what its request judges were shown, so that their answers can be graded

**Version / slug:** `group-request-judges-keep-what-they-were-shown`

**Change class:** capability — ladder: not applicable: this adds a private record on development agents only, under a switch that exists already, and it changes no decision and nothing a person sees

## Summary of the change

runtime.ts hands the masked question to the decision log before the question goes into the queue. IntelligenceRouter.ts passes the account on when the provider reported it. judgedInputCapture.ts puts it beside the answer. DecisionQualityRecorderImpl.ts keeps the first characters of the answer out of the views. provenanceCoverage.ts lists these judges as recorded.

## Composition

The single member is upgrades/side-effects/request-judges-keep-what-they-were-shown.md, with its plain record upgrades/side-effects/request-judges-keep-what-they-were-shown.eli16.md and its release fragment upgrades/next/request-judges-keep-what-they-were-shown.md.

## Decision-point inventory

None. Which questions are kept follows from a fixed list of six labels.

## 1. Over-block

None. When a copy cannot be made, the question is asked as always.

## 2. Under-block

The masking knows the usual forms of keys and tokens. Other private words of a message stay in the copy, which is why it never leaves the computer.

## 3. Level-of-abstraction fit

Simplest sound route: the one function through which all request judges ask.

## Framework generality

The same for claude-code, codex-cli, gemini-cli and pi-cli. The account is named only when the provider reports it.

## 4. Signal and authority

No new authority. The record decides nothing. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Deleting a conversation takes these copies out like the others. The regular cleanup removes old days. Grading reads the rows on the same computer.

## 6. External surfaces

None. No page, no message, no route and no setting.

## 7. Multi-machine posture

The copies stay on the computer that asked. They are never sent to another computer and never shown by the log's own views. They belong to the agent that asked. No route shows them to anybody, and only somebody who can read the files of that computer can open them.

## 8. Rollback cost

Revert the commit. Rows that exist go with the regular cleanup.

## Conclusion

Answers of the request judges can now be read beside what they were asked, on the computer of a development agent. One more row in the local log for each question of these judges. No additional model call and no network. The rows go with the regular cleanup, by default after 14 days.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. One row for each question. Nothing runs on afterwards.

## Evidence pointers

tests/integration/stop-gate-replay-input-provenance.test.ts, tests/unit/DecisionQualityRecorderImpl.test.ts. One more row in the local log for each question of these judges. No additional model call and no network. The rows go with the regular cleanup, by default after 14 days.

## Seen before

- **Searched:** the decision log, the way the other checks keep their question, every caller of the request judges, the deletion of a conversation, the views that show the log.
- **Found:** the switch, the masking and the clean-up existed. These judges were on the list of those still to come.
- **Reused:** the same function, the same switch and the same private part of the row.
- **Not a repeat:** twelve planned cases fail without the change, each on what it expects.
- **Honest limit:** the record shows what was asked and answered. Whether the answer was right is for a later reading.

## Constitution check

One completed run on 1 January 2027 at 08:07 Pacific, 113 standards, four possible points, all answered.

- **The choice of screens and other agents are not recorded, and a question goes on without a copy (Decision Provenance & Outcome Review)?** Kept. The choice of screens is listed by name as not recorded yet. Agents that are not development agents keep no private message text, on purpose. A judge that stopped because a copy failed would leave a request unread, which is worse than one missing row.
- **No ladder for a new capability (Maturation Path)?** Kept. The switch `toneGate.replayInput` already has its entry on the feature ladder, and three other checks use it. This change puts five more kinds of questions under the same switch and adds none of its own.
- **The simplest route is named without the assessment of start, end and limits (Simplest Robust Route)?** Answered here. The same function, switch and row as the other checks are used. A row starts only with a question and ends with its answer. The limit is the regular cleanup, by default 14 days, and the deletion of a conversation takes the text out earlier.
- **Who owns the copies and who may read them (An Instar Agent Always Serves a Team)?** Changed. The description now says that the copies belong to the agent that asked, that no view or route shows them to anybody, and that only somebody who can read the files of that computer can open them.

## Second-pass review

**Reviewer:** Identity and Security Levels for the code. Claude Builder Two wrote the change.

**Verdict:** PASS by Identity and Security Levels on 1 January 2027. They wrote none of the code or the cases and did not run the tests.

1. The account is kept only when the provider reports it. Otherwise it stays empty and is never guessed.
2. The first characters of an answer no longer appear in the views of the log for these judges.
3. A question that waits in the queue carries the time at which it was put there, so that the deletion of a conversation reaches it as well.
