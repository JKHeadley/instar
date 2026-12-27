# The Codex delivery reader survives new record kinds and interrupted turns, with a new signed trial: side effects

**Change class:** correction — corrects: observed: in a replay on 2026-12-25 of 142 interactive Codex conversations since 16 December the reader stopped in every one — surface: whether a message to a Codex session is known to have arrived

Tier 1. Three runtime files, src/core/CodexDeliveryObserver.ts, src/core/InboundDeliveryStore.ts and src/core/SessionManager.ts, and two with the evidence of the trial. Test file: tests/unit/CodexDeliveryObserver.test.ts.

- **Harm removed.** A reader follows the transcript of a Codex conversation and confirms that a typed message was taken in. It stopped at every record kind it did not know, at an interrupted turn, and when the first message came inside a running turn. After a stop every open message of that conversation counted as "unknown", and a message that was typed but not submitted got no second try. Replayed on 2026-12-25 over 142 interactive conversations since 16 December: the reader before this change stopped in all 142, mostly at a record kind that newer Codex releases write. With this change it reads 139 of them from the first message that comes to an idle session, and all 140 that could be tried from a message that comes while Codex is working. The reader is switched off everywhere until its trial has been repeated, so messages to Codex have no confirmation at all today.
- **Smallest change.** An unknown record kind is stepped over and counted instead of ending the reading. An interrupted turn ends its turn. Three faults that the rehearsals of the trial showed are repaired in the same files, because each change to these files needs the whole trial again: the time to see a message runs from its typing, a copy left by an earlier move gives way to the present owner, and a message that comes in before the record of a move is typed once the record is there. No setting removes the faults, and none is added.
- **Left out on purpose.** A message just before an automatic compaction. Codex writes the shortened conversation in its own form then, and the message can still end as unknown: 3 of the 142 conversations in the replay. It is named as a known gap in the specification. Every later finding is also left out, unless it loses or doubles a message.
- **In both cases.** Before: an unknown record, an interrupted turn or a first message inside a running turn ended the reading, and all open messages of the conversation became unknown. After: the reading goes on, and the messages are confirmed. A broken line, a wrong conversation or a turn that ends without having begun still stops it, and that is now reported.
- **Over-block.** A record that is longer than 32 MiB still stops the reading. The longest one seen has 5.8 MB.
- **Under-block.** A new record kind that carries a message in a new form would be stepped over: that message ends as unknown, is never confirmed wrongly, and the new kind is reported once.
- **Layer and authority.** The reading stays in the observer and the state in the delivery store. Only the report of a problem goes to the existing collector for reduced service. It gets no new power. See docs/signal-vs-authority.md.
- **Interactions.** A report comes once for each kind of problem since the start of the server. After a stop the reading begins again at the next message of the conversation; before, it stayed stopped. An interrupted turn frees the next message, which waited behind it before.
- **Multi-machine posture.** The delivery rows belong to the machine that owns the conversation and move with it. The trial ran on two machines and moved the conversation in its course.
- **External surfaces.** The state of messages to Codex sessions, and one report for each kind of problem. The reader works only on machines where it is allowed: the setting that switches it off stands on four machines and is taken out after the installation as a step of its own.
- **Rollback.** Revert the commit. No migration or state repair.

## Constitution check

One run on these records, completed, six possible violations, in four groups.

- **Judgment Within Floors (three entries).** The limit of 32 MiB is a chosen one, about five times the longest record seen, and not a measured limit of the memory. Reaching it stops the reading of one conversation and is reported; it never confirms anything wrongly. The 15 minutes are the limit that was there before. They now run from the typing and no longer from the arrival, so a message that waited behind a long turn gets more time than before. Reporting each kind once keeps a new Codex release from raising one notice for every conversation; every further one is still counted in the status of the reader.
- **Parser fixtures.** Right for the unit tests: their transcripts are invented, because real ones are private conversations and stay out of the repository. The real bytes were read outside it: 142 real conversations in the replay, and the two hours of the trial with real Codex.
- **No Deferrals.** Right, and answered with dated commitments: the gap at a compaction is counted one week after the reader is on, and the two findings of the trial are being followed up on their own.
- **User-Facing Fixes Ship Live.** Right, and answered the same way: the setting that switches the reader off on four machines is taken out after the installation, with a date, and one real confirmed message is shown for each machine that runs Codex. Until then the correction is installed but does not work there.

## Seen before

- **Searched:** the specification of the delivery reader, its tests, the earlier drafts for the same fault, and the records of the first trial.
- **Found:** a draft that only reported a stop, and one that skipped a list of named kinds.
- **Differs:** the first would have left the reader stopped, and the second needs a change for every new kind. Both are replaced by this change.
