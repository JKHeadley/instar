- **Harm:** a reader follows the transcript of a Codex conversation and confirms that a typed message was taken in. It stopped at every record kind it did not know, at an interrupted turn, and when the first message came inside a running turn. After a stop every open message of that conversation counted as "unknown", and a message that was typed but not submitted got no second try. Replayed on 2026-12-25 over 142 interactive conversations since 16 December: the reader before this change stopped in all 142, mostly at a record kind that newer Codex releases write. With this change it reads 139 of them from the first message that comes to an idle session, and all 140 that could be tried from a message that comes while Codex is working. The reader is switched off everywhere until its trial has been repeated, so messages to Codex have no confirmation at all today.
- **Smallest change:** an unknown record kind is stepped over and counted instead of ending the reading. An interrupted turn ends its turn. Three faults that the rehearsals of the trial showed are repaired in the same files, because each change to these files needs the whole trial again: the time to see a message runs from its typing, a copy left by an earlier move gives way to the present owner, and a message that comes in before the record of a move is typed once the record is there. No setting removes the faults, and none is added.
- **Left out on purpose:** a message just before an automatic compaction. Codex writes the shortened conversation in its own form then, and the message can still end as unknown: 3 of the 142 conversations in the replay. It is named as a known gap in the specification. Every later finding is also left out, unless it loses or doubles a message.

# Side-Effects Review — Group: the Codex delivery reader survives new record kinds and interrupted turns, with a new signed trial

**Version / slug:** `group-codex-reader-steps-over`

**Change class:** correction — corrects: observed: in a replay on 2026-12-25 of 142 interactive Codex conversations since 16 December the reader stopped in every one — surface: whether a message to a Codex session is known to have arrived

## Composition

The single member is upgrades/side-effects/codex-reader-steps-over.md, with its plain record upgrades/side-effects/codex-reader-steps-over.eli16.md and its release fragment upgrades/next/codex-reader-steps-over.md.

## Summary of the change

The reader that confirms messages to Codex sessions stopped at every record kind it did not know and at every interrupted turn, and then left all open messages of the conversation unknown. It now steps over and counts unknown kinds and ends an interrupted turn. The change carries the signed record of a new two-hour trial, which allows the reader to be switched on again. Tier 1, one runtime file.

## Decision-point inventory

`whether an unknown record ends the reading` — invariant; basis: irreversible-consequence; evidence: a message is confirmed only by its exact text inside its own turn, so an unknown record can never confirm one, while a stopped reader leaves every later message without a second try.
`how long one record may be` — invariant; basis: external-constraint; evidence: the record has to fit into memory once; the limit is five times the longest record in 142 conversations, and reaching it is reported.
`how long a typed message may stay unseen` — invariant; basis: enumerable-domain; evidence: the 15 minutes that were there before; only their start moved from the arrival to the typing.

## What happens in both cases

Before: an unknown record, an interrupted turn or a first message inside a running turn ended the reading, and all open messages of the conversation became unknown. After: the reading goes on, and the messages are confirmed. A broken line, a wrong conversation or a turn that ends without having begun still stops it, and that is now reported.

## 1. Over-block

A record that is longer than 32 MiB still stops the reading. The longest one seen has 5.8 MB.

## 2. Under-block

A new record kind that carries a message in a new form would be stepped over: that message ends as unknown, is never confirmed wrongly, and the new kind is reported once.

## 3. Level-of-abstraction fit

The reading stays in the observer and the state in the delivery store. Only the report of a problem goes to the existing collector for reduced service.

## 4. Signal and authority

No new authority. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is moved, and no model call is added.

## 5. Interactions

A report comes once for each kind of problem since the start of the server. After a stop the reading begins again at the next message of the conversation; before, it stayed stopped. An interrupted turn frees the next message, which waited behind it before.

## 6. External surfaces

The state of messages to Codex sessions, and one report for each kind of problem. The reader works only on machines where it is allowed: the setting that switches it off stands on four machines and is taken out after the installation as a step of its own.

## 6b. Operator-surface quality

No operator surface.

## 6c. Delight the user

- Screenshots: no visible change — no screen changes; the state of messages to Codex sessions is read more reliably

## 7. Multi-machine posture

The delivery rows belong to the machine that owns the conversation and move with it. The trial ran on two machines and moved the conversation in its course.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Constitution check

One run on these records, completed, six possible violations, in four groups.

- **Judgment Within Floors (three entries).** The limit of 32 MiB is a chosen one, about five times the longest record seen, and not a measured limit of the memory. Reaching it stops the reading of one conversation and is reported; it never confirms anything wrongly. The 15 minutes are the limit that was there before. They now run from the typing and no longer from the arrival, so a message that waited behind a long turn gets more time than before. Reporting each kind once keeps a new Codex release from raising one notice for every conversation; every further one is still counted in the status of the reader.
- **Parser fixtures.** Right for the unit tests: their transcripts are invented, because real ones are private conversations and stay out of the repository. The real bytes were read outside it: 142 real conversations in the replay, and the two hours of the trial with real Codex.
- **No Deferrals.** Right, and answered with dated commitments: the gap at a compaction is counted one week after the reader is on, and the two findings of the trial are being followed up on their own.
- **User-Facing Fixes Ship Live.** Right, and answered the same way: the setting that switches the reader off on four machines is taken out after the installation, with a date, and one real confirmed message is shown for each machine that runs Codex. Until then the correction is installed but does not work there.

## Conclusion

The reader can be switched on again. It rests on a trial of two hours whose record is part of this change.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The change starts and repeats nothing new. No registered class names this fault.

## Evidence pointers

tests/unit/CodexDeliveryObserver.test.ts.

## Seen before

- **Searched:** the specification of the delivery reader, its tests, the earlier drafts for the same fault, and the records of the first trial.
- **Found:** a draft that only reported a stop, and one that skipped a list of named kinds.
- **Differs:** the first would have left the reader stopped, and the second needs a change for every new kind. Both are replaced by this change.

## Second-pass review

**Reviewer:** the non-author reviewer, who did not write the change

PASS for the code, by reading (2026-12-26), on the commit the trial ran on. This package adds to that code only the signed record of the trial, the renewed list of certified files, the two documents, and one old test turned round (it wanted the reader to stay off and now wants the new record to switch it on). The reader of the change also counted the records of the trial independently, approved the run, and asked for one sentence to stand in every public text: the way in is proven, not the whole conversation. It is there.
