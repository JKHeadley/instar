# The message check no longer carries a part that could not decide anything: side effects

**Change class:** correction — corrects: observed: a reading of the program on 25 December 2026 showed that every message check carried rules for a permission that is never handed to it — surface: the check that reads each outgoing message before it is sent

Tier 1. Runtime file: src/core/MessagingToneGate.ts, src/server/routes.ts, src/core/operator-errand.ts, src/core/types.ts, src/config/ConfigDefaults.ts, src/core/devGatedFeatures.ts, src/data/feature-ladders.json, src/data/stageBCertifiedSet.ts, src/messaging/TelegramAdapter.ts (comments only), scripts/replay-failure-callout.mjs, src/data/benchmarkPredictions.json and src/data/benchmarkDivergenceRegistry.ts (the new measurement); removed: src/core/standing-authorization.ts, src/core/ask-when-authorized.ts, src/core/bias-to-action-telemetry.ts. Test file: tests/unit/reach-aware-false-blocker.test.ts, tests/unit/tone-gate-replay-input-capture.test.ts, tests/unit/tone-gate-replay-boundaries.test.ts, tests/unit/bounded-input-review-batch1.test.ts, tests/unit/benchmarkDivergenceRegistry.test.ts; four test files of the removed part go with it.

- **Harm removed.** Every outgoing message is read by a check before it is sent. The check was given a rule about permissions the owner had already granted. In live use the program never hands such a permission over, so the rule could not change a single verdict. Its text, 1,551 characters, still went into every check, and the program searched the history of the conversation each time for a result it did not use.
- **Smallest change.** The rule, the search and everything that exists only for them are taken out. One sentence stays, because every check has it today: asking for an approval is not a mistake. One sentence in a neighbouring rule named the removed part and now says what already holds: any other message sent through the account of the owner is not covered. The stored measurement of the check is replaced by one made with the new text.
- **Left out on purpose.** All other rules of the check, word for word. The marks "forwarded" and the sender number in the message history, because other readers of approvals need them. An old setting in an installation is ignored, and an old log file is left where it is.
- **Over-block and under-block.** If somebody wants to catch repeated questions for the same permission later, it has to be built again. The trial says that this way of doing it did not work well.
- **Failure.** As before. If the check cannot give a verdict, the message is not sent. The removed search was built so that its own errors changed nothing.
- **Does the server wait?** No. Each check reads a little less, and one search of the history is gone.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Nothing is stored or shared. Each machine checks its own messages. During an update two machines may use the old and the new text for a while. The text has a new version name, so their verdicts are not counted together.
- **External surfaces.** The verdict on outgoing messages. The words of the answers and the names of the rules do not change. The version name of the rules text changes, so old and new verdicts can be counted apart. Development agents can store the inputs of a check to repeat it later. An input stored before this change still holds the removed section and is refused as sha-mismatch when the new program tries to repeat it. It is not judged wrongly. Any change of the fixed rules text has this effect already.
- **Rollback.** Revert the commit. No migration or state repair.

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

## Framework generality

No difference between claude-code, codex-cli and gemini-cli. The check runs in the server for all of them.
