- **Harm:** every outgoing message is read by a check before it is sent. The check was given a rule about permissions the owner had already granted. In live use the program never hands such a permission over, so the rule could not change a single verdict. Its text, 1,551 characters, still went into every check, and the program searched the history of the conversation each time for a result it did not use.
- **Smallest change:** the rule, the search and everything that exists only for them are taken out. One sentence stays, because every check has it today: asking for an approval is not a mistake. One sentence in a neighbouring rule named the removed part and now says what already holds: any other message sent through the account of the owner is not covered. The stored measurement of the check is replaced by one made with the new text.
- **Left out on purpose:** all other rules of the check, word for word. The marks "forwarded" and the sender number in the message history, because other readers of approvals need them. An old setting in an installation is ignored, and an old log file is left where it is.

# Side-Effects Review — Group: the message check no longer carries a part that could not decide anything

**Version / slug:** `group-message-check-drops-a-part-that-never-decided`

**Change class:** correction — corrects: observed: a reading of the program on 25 December 2026 showed that every message check carried rules for a permission that is never handed to it — surface: the check that reads each outgoing message before it is sent

## Summary of the change

src/core/MessagingToneGate.ts loses the rule, its section and its signal line, keeps one sentence, and gets a new version name for the rules text. src/server/routes.ts loses the search and the note. Three files that existed only for it are removed, with their setting, its entry in the list of features, and their tests. src/messaging/TelegramAdapter.ts changes only in comments. The stored measurement of the check is the one of the new text. Tier 1.

## Composition

The single member is upgrades/side-effects/message-check-drops-a-part-that-never-decided.md, with its plain record upgrades/side-effects/message-check-drops-a-part-that-never-decided.eli16.md and its release fragment upgrades/next/message-check-drops-a-part-that-never-decided.md.

## Decision-point inventory

One rule of the message check goes. It is a judgment by a model, and in live use it never had the input it needs. No other rule and no hard limit changes.

## 1. Over-block

The risk was that an honest question to the owner is stopped, because the removed section also said that asking for an approval is not a mistake. That sentence stays. In the comparison the rule group it belongs to stopped none of the 12 real questions and none of the 3 cases beside them, in 30 readings with the new text.

## 2. Under-block

A repeated question for a permission already given is let through by this check, as it is today in live use. Where a second session compares each question with earlier approvals, it can catch it there.

## 3. Level-of-abstraction fit

Simplest sound route: the program, because the text and the search are built there. Leaving the rule and only removing the search would keep the text in every check. Switching the rule on was tried and caught 1 of 12.

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The check runs in the server for all of them.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The rule about work the agent could do itself named the removed section in one sentence. That sentence now says what already held in live use. How the check treats stored access data was not part of the comparison. The comparison used made-up holds, which are clearer than real ones; so the number of stopped messages per rule is compared for seven days before and after the installation.

## 6. External surfaces

The verdict on outgoing messages. The words of the answers and the names of the rules do not change. The version name of the rules text changes, so old and new verdicts can be counted apart. Development agents can store the inputs of a check to repeat it later. An input stored before this change still holds the removed section and is refused as sha-mismatch when the new program tries to repeat it. It is not judged wrongly. Any change of the fixed rules text has this effect already.

## 7. Multi-machine posture

Nothing is stored or shared. Each machine checks its own messages. During an update two machines may use the old and the new text for a while. The text has a new version name, so their verdicts are not counted together.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The change removes a part without effect in live use and claims nothing more. Measured on 25 and 26 December 2026 on 22 texts, each read twice with the old and twice with the new text by the model that does the live check. No text got a different verdict in both runs. Single runs that differed from their twin: three with the old text, five with the new one. In a separate trial with the removed rule switched on, it caught 1 of the 12 cases it was written for. The stored benchmark of the check belongs to one exact text, so it was measured again on 26 December 2026 with the new text and the model that checks today: 14 cases, each twice, 26 of 28 answers as expected. All 8 good messages passed and all 20 bad ones were held. The two misses were held under another rule than expected: one named the rule about commands instead of the one about addresses; in the other the program threw away two correct answers of the model as contradictory and reported that no verdict was possible. The same happened with the old text. The results of July for four other models are taken out, because they belong to the old text.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. After the installation the number of stopped messages per rule is compared, seven days before and after. The benchmark project does this.

## Evidence pointers

tests/unit/reach-aware-false-blocker.test.ts, tests/unit/tone-gate-replay-input-capture.test.ts, tests/unit/tone-gate-replay-boundaries.test.ts, tests/unit/bounded-input-review-batch1.test.ts, tests/unit/benchmarkDivergenceRegistry.test.ts; four test files of the removed part go with it. Measured on 25 and 26 December 2026 on 22 texts, each read twice with the old and twice with the new text by the model that does the live check. No text got a different verdict in both runs. Single runs that differed from their twin: three with the old text, five with the new one. In a separate trial with the removed rule switched on, it caught 1 of the 12 cases it was written for. The stored benchmark of the check belongs to one exact text, so it was measured again on 26 December 2026 with the new text and the model that checks today: 14 cases, each twice, 26 of 28 answers as expected. All 8 good messages passed and all 20 bad ones were held. The two misses were held under another rule than expected: one named the rule about commands instead of the one about addresses; in the other the program threw away two correct answers of the model as contradictory and reported that no verdict was possible. The same happened with the old text. The results of July for four other models are taken out, because they belong to the old text.

## Seen before

- **Searched:** every use of the removed rule, its search, its setting, its log and its tests in the program, scripts and documents.
- **Found:** the rule comes from docs/specs/BIAS-TO-ACTION-SPEC.md. It goes back to a request of the owner. The file calls itself a faithful form of that request; in use this did not come true. The rule was built as a trial that only watches and was never switched to deciding.
- **The wish stays open:** more independence and fewer needless questions remain an open request with its own owner in our list. This change does not close it.
- **In its place:** a working practice, not a part of the program. In the installation where this was developed, a second session compares each question with the approvals already given before it goes out, and a count once a week is planned. Other installations have no replacement; the rule had no effect there either.
- **Differs:** the neighbouring rules about work handed to the owner stay. In live use they do stop messages.

Tone-check trial: 22 texts, each read twice with the old and twice with the new wording by the model that does the live check; no text got a different verdict in both runs, single runs differed from their twin three times with the old wording and five times with the new one. With the new wording 14 stored benchmark cases, each twice: 26 of 28 as expected. Evidence: src/data/benchmarkPredictions.json, entry tone-gate, and the measurement in this record.

## Constitution check

One completed run, 113 standards, three possible points, all answered here. No code changed.

- **A repeated question for a permission already given gets through.** Yes, and it gets through today as well: in live use the removed rule was never handed a permission, so it stopped none. The removal takes away a text, not a protection. The wish behind it stays open with its own owner in our list, and the record says that this change does not close it. Switching the rule on was tried first: it caught 1 of the 12 cases it was written for.
- **The replacement depends on somebody remembering.** Partly right. It is a working practice of one installation, and the record calls it that, not a part of the program. It is not offered as an equal replacement, because the removed part did no work that would need one. Whether it is enough is a question for the open request, which will need something built if it is not.
- **A statement about the owner needs its source.** The source exists and was read: the message behind the specification is known by its number to the project that ordered the change and to the owner's coordinating session, which confirmed the removal. The public text says only that the part goes back to a request of the owner. It leaves out the number and the words on purpose, because private messages do not belong in public.

## Second-pass review

**Reviewer:** Instar Benchmark, a session that did not write the change. It set the rules of the comparison before the first call and judged the result on 26 December 2026. Ladder Operations reads the package before it is accepted, because src/server/routes.ts changes.

**Verdict:** PASS on the comparison, with two conditions.

1. Only the agreed part goes, and the text the program builds is the text that was compared. All 24 built texts were equal to the compared ones, and the file that builds them has not changed since.
2. The number of stopped messages per rule is compared for seven days before and after the installation, because made-up holds are clearer than real ones.

It then measured the new text with the 14 stored cases, each twice, by the model that checks today: 26 of 28 as expected. The rules were fixed before the first call. Both misses held the message, but not under the expected rule. Increasing Throughput, which did not write the change either, compared the moved change line by line and gave its PASS.

Named as not shown: better judgment, and how the check treats stored access data.
