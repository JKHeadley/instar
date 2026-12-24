# The speaker election reports a verdict once: side effects

**Change class:** correction — corrects: observed: on 24 December 2026 from 09:22:04 to 09:50:12 PT the server log of one agent held 395 lines "[SpeakerElection] topic N: speak=true", 7.7 percent of its bytes, for five topics whose speaker did not change — surface: the line is written once for each topic and again only on a change

Tier 1. Files: src/monitoring/SpeakerElection.ts (one condition and a small memory), tests/unit/SpeakerElection.test.ts, upgrades/next/speaker-election-log-once.md (release note).

- **Harm removed.** 395 lines without news in 28 minutes, 2,829 since 06:08 PT the same day. Whoever looks for a failure searches through them.
- **Smallest change.** The election remembers for each topic the reason it last reported and reports again when it differs. A "dwell-hold" repeats a verdict already reported and does not count as a change; counting it would have left 140 of the 395 lines.
- **Left out on purpose.** The verdicts, the dwell time, the measurement line "[SpeakerElection.ownerLiveness]" and the record of withheld messages stay as they are. No setting is added.

## Review

- **Over-block.** None. The election decides exactly as before; only the report of it changes.
- **Under-block.** The log no longer shows how often the election was asked. Searched for a reader of that number in the source, the tests and the scripts: none.
- **Layer and authority.** The condition sits where the hook is called, so every user of the hook gets the same rule. There is one user, the server log. The hook has no authority. See docs/signal-vs-authority.md.
- **Observability.** The verdict in force can be read from the log: it is the last one written for that topic. The exception is as old as the line: while the feature is off or only one machine is seen, the server writes nothing and this machine speaks, even if the last line says false; the next decided verdict after that is written again. If writing it fails, it is not remembered as reported and is tried again at the next decision. A withheld message is still noted as before: a standby notice writes its own line every time it is withheld, and the feature evidence keeps one row an hour for each topic and reason. What goes is the repeated line for a promise's progress message that another machine speaks for; the first one and every change stay.
- **Interactions.** A hook that throws is still swallowed. After a restart each topic is reported once again.
- **External surfaces.** None.
- **Multi-machine posture.** Machine-local by design: each machine reports its own verdicts in its own log.
- **Migration.** No separate step is needed. Existing agents get the condition as part of the program with their normal update, the same way as new ones. No setting, stored file, hook or skill changes.
- **Rollback.** Revert the commit. Nothing is stored; the memory is bounded and lives in the process.

## Seen before

- **Searched:** every use of the election's hook and every place that names the line, in the source, tests, notes and design texts.
- **Found:** docs/specs/degradation-is-an-event.md, which already says that such verdicts are frequent and normal and that reporting every one risks noise.
- **Differs:** that text speaks about notices to people; this is the log line itself.

## Constitution check

Run once on 24 December 2026 at 17:53 UTC (112 standards, two findings):

- **Verify the State, Not Its Symbol:** a failed report would have been remembered as reported. Correct, and changed: the reason is remembered only after the report succeeded, and the test covers it.
- **Judgment Within Floors:** the limit of one evidence row an hour is older than this change and is not touched by it. What else notes a withheld message is written above.

## Second-pass review

**Reviewer:** Echo's session for ladder operations, not the author. Its verdict on the sealed commit is given with the hand-in.
