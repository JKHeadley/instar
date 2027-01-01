# When a conversation is deleted, its words also leave the private copies in the decision log: side effects

**Change class:** correction — corrects: observed: on 1 January 2027 a reading of the code showed that deleting a conversation destroyed the keys of its saved words, while the decision log kept the same words in the questions of its model checks — surface: the local decision log of a development agent

Tier 1. Runtime file: src/core/JudgmentProvenanceLog.ts, src/core/judgedInputCapture.ts, src/intentAlignment/SealedQuotes.ts, src/intentAlignment/runtime.ts, src/server/AgentServer.ts, src/data/awareness/tone-gate-replay-input.md, docs/specs/user-intent-alignment.md, docs/specs/user-intent-alignment.eli16.md. Test file: tests/unit/JudgmentProvenanceLog.test.ts, tests/unit/intent-alignment-records.test.ts, tests/integration/stop-gate-replay-input-provenance.test.ts, tests/e2e/intent-alignment-alive.test.ts.

- **Harm removed.** A development agent keeps the questions that some of its model checks were shown, and their answers, to see later how well they decide. These questions hold words of conversations. When a conversation is deleted, its saved words become unreadable, but the copies in the decision log stayed until the regular cleanup, normally about 14 days. This was seen in the code on 1 January 2027. Nobody was seen to be harmed by it.
- **Smallest change.** A deletion now also takes these questions and answers out of the log, on every computer of the agent that the deletion reaches.
- **Left out on purpose.** The rows themselves, with their times, models, results and numbers, stay. The switch for these copies, the cleanup after 14 days and all other logs stay as they are. The copies of other checks in the same log are not covered: the message check, the stop check, the completion-claim check and the first-decision checks. They get a change of their own.
- **Over-block and under-block.** Over-block: copies that have nothing to do with the deleted conversation go too, because one question holds words of several messages. Under-block: the copies of the other checks named above stay until the regular cleanup.
- **Failure.** A day file that cannot be read or replaced is tried again after 30 seconds, then after twice as long each time, at most one hour. The others are cleared first. If the mark cannot be written, the clearing runs all the same and writes the mark again after an incomplete pass. Only a restart before the mark is on disk would end it early.
- **Does the server wait?** Nothing waits for it. The clearing runs on the chain on which the log writes, after the deletion is done.
- **Layer and authority.** No new authority. Nothing is approved, refused or sent. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer clears its own log when the deletion reaches it, also one that was made on another computer. A computer that is switched off does it when it hears of the deletion. An older version keeps its copies until its regular cleanup.
- **External surfaces.** None. No page, no message, no route and no setting. The rows of the log say `capture-cleared` where a text was taken out.
- **Rollback.** Revert the commit. Texts that were taken out do not come back. Everything else in the log stays readable.
- LIVE: on with the installation.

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

## Framework generality

The log and the deletion run in the agent's server. They are the same for claude-code, codex-cli, gemini-cli and pi-cli.
