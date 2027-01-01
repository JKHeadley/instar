- **Harm:** a development agent keeps the questions that some of its model checks were shown, and their answers, to see later how well they decide. These questions hold words of conversations. When a conversation is deleted, its saved words become unreadable, but the copies in the decision log stayed until the regular cleanup, normally about 14 days. This was seen in the code on 1 January 2027. Nobody was seen to be harmed by it.
- **Smallest change:** a deletion now also takes these questions and answers out of the log, on every computer of the agent that the deletion reaches.
- **Left out on purpose:** the rows themselves, with their times, models, results and numbers, stay. The switch for these copies, the cleanup after 14 days and all other logs stay as they are. The copies of other checks in the same log are not covered: the message check, the stop check, the completion-claim check and the first-decision checks. They get a change of their own.

# Side-Effects Review — Group: when a conversation is deleted, its words also leave the private copies in the decision log

**Version / slug:** `group-deleted-words-leave-the-decision-log`

**Change class:** correction — corrects: observed: on 1 January 2027 a reading of the code showed that deleting a conversation destroyed the keys of its saved words, while the decision log kept the same words in the questions of its model checks — surface: the local decision log of a development agent

## Summary of the change

JudgmentProvenanceLog.ts gets one function that takes the private question and answer out of waiting rows and all day files. It leaves a mark until all are done. judgedInputCapture.ts notes when a copy was made, so that a late one can be refused. SealedQuotes.ts reports the first destruction of a key, runtime.ts and AgentServer.ts connect both news to the log. The awareness note and the description of request tracking say what is covered and what is not.

## Composition

The single member is upgrades/side-effects/deleted-words-leave-the-decision-log.md, with its plain record upgrades/side-effects/deleted-words-leave-the-decision-log.eli16.md and its release fragment upgrades/next/deleted-words-leave-the-decision-log.md.

## Decision-point inventory

One: was this copy made before the deletion or within ten minutes after it. It is decided by the time alone. No judgment is involved.

## 1. Over-block

For ten minutes after a deletion no new copy of this kind is kept. The checks themselves go on as before, and only the later look at how well they decided loses these rows.

## 2. Under-block

A copy of the log that somebody made elsewhere is not reached.

## 3. Level-of-abstraction fit

Simplest sound route: the log itself, the one place through which every such copy is written.

## Framework generality

The log and the deletion run in the agent's server. They are the same for claude-code, codex-cli, gemini-cli and pi-cli.

## 4. Signal and authority

No new authority. Nothing is approved, refused or sent. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

Grading the checks skips rows that say `capture-cleared`, as it skips other rows without a text. The regular cleanup can remove a day while the clearing runs, and such a day is skipped.

## 6. External surfaces

None. No page, no message, no route and no setting. The rows of the log say `capture-cleared` where a text was taken out.

## 7. Multi-machine posture

Each computer clears its own log when the deletion reaches it, also one that was made on another computer. A computer that is switched off does it when it hears of the deletion. An older version keeps its copies until its regular cleanup.

## 8. Rollback cost

Revert the commit. Texts that were taken out do not come back. Everything else in the log stays readable.

## Conclusion

Words of a deleted conversation no longer stay in the questions and answers that these checks left in the log. Only after a deletion: one walk over the day files of the log, normally 14 of them. Files without such a copy are read and not written. No model call and no network.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each deletion starts one clearing. A clearing that is not complete is tried again until it is, with waits that double from 30 seconds to one hour. Only one try waits at a time, and it ends when a clearing succeeds.

## Evidence pointers

tests/unit/JudgmentProvenanceLog.test.ts, tests/unit/intent-alignment-records.test.ts, tests/integration/stop-gate-replay-input-provenance.test.ts, tests/e2e/intent-alignment-alive.test.ts. Only after a deletion: one walk over the day files of the log, normally 14 of them. Files without such a copy are read and not written. No model call and no network.

## Seen before

- **Searched:** the decision log and everything that writes such copies, the way a conversation is deleted here and on another computer, the destruction of keys, the regular cleanup, earlier changes.
- **Found:** the deletion already reached the keys and the saved requests on each computer, but not this log.
- **Reused:** the existing news of a deletion, the existing record of destroyed keys and the one chain on which the log writes.
- **Not a repeat:** eight planned cases fail without the change, each on what it expects.
- **Honest limit:** a clearing that a restart cuts short is finished at the next start only if its mark could be written to disk.

## Constitution check

One completed run on 1 January 2027 at 05:41 Pacific, 113 standards, five possible points, all answered.

- **May a clearing that fails be tried again without an end (No Unbounded Loops, Capacity Safety, two points)?** Changed. The first version tried every 30 seconds for as long as it took. Now each wait is twice as long as the one before, up to one hour, and only one try waits at a time. It does not give up, because the words still have to go.
- **Why are copies left out for ten minutes after a deletion (Judgment Within Floors)?** A question can be put together from words that were read just before the deletion. Its origin cannot be told apart, because one question holds words of several messages. The checks themselves go on and decide as before. Only the copy for the later look at them is missing.
- **Can a restart end a clearing unnoticed when its mark could not be written (nothing that mattered is silently lost)?** In this one case yes: the disk refuses the empty mark file, and the computer also restarts before a later try could write it. The failure stands in the server's log, each incomplete pass writes the mark again, and the regular cleanup still removes the text, normally after about 14 days. The description of request tracking names this limit.
- **Are the copies of the other checks put off without a plan (No Deferrals)?** No. They are an ordered change of their own, recorded on 1 January 2027, with a builder, a reader and a day. It builds on the clearing made here.

## Second-pass review

**Reviewer:** Identity and Security read the code in four rounds by 1 January 2027. They wrote none of the code or the cases and did not run the tests.

**Verdict:** PASS

1. The first version stopped at the first day file that could not be cleared, and the later days kept their text. Now every day gets its turn, and the clearing goes on until all are done.
2. The first version never wrote a mark again that had failed. Now an incomplete pass writes it again.
3. Restart recovery depends on the mark reaching the disk. The page that describes request tracking says so.
4. The deletion here, the one from another computer, the waiting rows and the check for late answers are right as they were.
5. The copies of other checks are left out on purpose and named as exceptions. They get a change of their own.
6. A try that still waited could take out text that was kept later. Now a clearing that succeeds ends it, and the waits start again at 30 seconds only after the mark is gone.
