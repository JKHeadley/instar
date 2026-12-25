# A repeated refusal is written to disk once: side effects

**Change class:** correction — corrects: observed: on 2026-12-25 between 02:18 and 03:13 Pacific the running server wrote the unchanged refusal of another machine to disk again on every check, 150 to 266 forced writes and 1.3 to 5.1 seconds of standstill in every five minutes — surface: src/core/GraphCustodyPeerFrontier.ts

Tier 1. Runtime file: src/core/GraphCustodyPeerFrontier.ts. Test file: tests/integration/graph-custody-peer-frontier.test.ts.

- **Harm removed.** While another machine keeps refusing the check of the conversation graph, the server writes that same refusal to disk again on every check. Only the time in it changes. Each write forces the disk several times and the whole server waits for it. Since the installation of 25 December 2026, 02:13 Pacific, that was 150 to 266 forced writes and 1.3 to 5.1 seconds of standstill in every five minutes.
- **Smallest change.** The server remembers which refusal it has fully written and read back since its start. If the same one comes again and still stands on disk, it writes nothing.
- **Left out on purpose.** The question why the other machine refuses, and the forced writes themselves: a new or changed refusal is stored as safely as before.
- **What the record says.** Its time is now the time of the first such refusal since the start, not of the latest. Nothing reads that time.
- **Safety on disk.** A refusal counts as written only after the forced write and the reading back in this process. After a crash in the middle the next refusal is written in full.
- **Over-block and under-block.** Unchanged. The refusal on disk still blocks, and a verified answer still removes it.
- **Failure.** If the record on disk cannot be read or is not valid, the function fails as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine keeps its own record of who refused it, as before. Nothing is sent, and what a machine may serve while a refusal stands does not change.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of the peer check of the conversation graph and open changes that touch src/core/GraphCustodyPeerFrontier.ts.
- **Found:** the file reuses a verified history check for five minutes since an earlier correction, because that check also ran on every upkeep round. Nothing does the same for a refusal.
- **Differs:** this change covers the refusal, and it compares with what is on disk each time instead of trusting a time limit.

## Constitution check

One completed run, 112 standards, no finding.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a file of the server and no session program.
