- **Harm:** while another machine keeps refusing the check of the conversation graph, the server writes that same refusal to disk again on every check. Only the time in it changes. Each write forces the disk several times and the whole server waits for it. Since the installation of 25 December 2026, 02:13 Pacific, that was 150 to 266 forced writes and 1.3 to 5.1 seconds of standstill in every five minutes.
- **Smallest change:** the server remembers which refusal it has fully written and read back since its start. If the same one comes again and still stands on disk, it writes nothing.
- **Left out on purpose:** the question why the other machine refuses, and the forced writes themselves: a new or changed refusal is stored as safely as before.

# Side-Effects Review — Group: a repeated refusal is written to disk once

**Version / slug:** `group-a-repeated-refusal-is-written-once`

**Change class:** correction — corrects: observed: on 2026-12-25 between 02:18 and 03:13 Pacific the running server wrote the unchanged refusal of another machine to disk again on every check, 150 to 266 forced writes and 1.3 to 5.1 seconds of standstill in every five minutes — surface: src/core/GraphCustodyPeerFrontier.ts

## Summary of the change

An unchanged refusal of another machine is no longer written to disk again. Tier 1, about six lines in one runtime file.

## Composition

The single member is upgrades/side-effects/a-repeated-refusal-is-written-once.md, with its plain record upgrades/side-effects/a-repeated-refusal-is-written-once.eli16.md and its release fragment upgrades/next/a-repeated-refusal-is-written-once.md.

## Decision-point inventory

None added. Which refusals block, and what they block, is unchanged.

## 1. Over-block

None. The same refusals block as before.

## 2. Under-block

None. A new or changed refusal is written as before, and so is the first one after a start.

## 3. Level-of-abstraction fit

Simplest sound route: the function that writes the refusal knows best whether it has just written the same one. A time limit instead would leave a window in which a lost file goes unnoticed.

## Framework generality

The change is the same for claude-code, codex-cli and gemini-cli agents: it concerns a file of the server and no session program.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

A verified answer removes the refusal and the memory of it, so the next refusal is written again. The upkeep of the conversation graph calls the function as often as before.

## 6. External surfaces

None.

## 7. Multi-machine posture

Each machine keeps its own record of who refused it, as before. Nothing is sent, and what a machine may serve while a refusal stands does not change.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The server waits for the disk once per refusal instead of at every check. That it does so on a running server is not claimed: the same record of blocking calls is read after the next installation. Counted on 25 December 2026 in the record of blocking calls of one server, version 1.3.2514, in twelve windows of five minutes: 150 to 266 forced writes from this one function in each, 1.3 to 5.1 seconds of waiting.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; repeated writes fall away.

## Evidence pointers

tests/integration/graph-custody-peer-frontier.test.ts, and the record of blocking calls.

## Seen before

- **Searched:** the history of the peer check of the conversation graph and open changes that touch src/core/GraphCustodyPeerFrontier.ts.
- **Found:** the file reuses a verified history check for five minutes since an earlier correction, because that check also ran on every upkeep round. Nothing does the same for a refusal.
- **Differs:** this change covers the refusal, and it compares with what is on disk each time instead of trusting a time limit.

## Constitution check

One completed run, 112 standards, no finding.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. A crash between the renaming and the forced write of the folders is covered. The memory is set as the very last act, after both forced writes and the reading back. An error before it leaves no entry, and a new process starts empty and writes.
2. Nobody reads the time in the record; only its format is checked.
3. The object lives as long as the process, so the saving is real.
4. Private serving stays closed as before, because that check reads the file itself every time.
5. Note, no condition: if the file is damaged, the early check now fails before the machine is marked as uncertain in memory. While the file lies there the result is the same, because the check for private serving fails on it too. Only if somebody then deletes the file is the machine free until the next check. Left as it is.
