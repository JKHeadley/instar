# Side-Effects Review — A message between agents no longer waits until the server has read all stored messages after a start

**Version / slug:** `group-no-letter-waits-for-the-first-read-after-a-start`

**Change class:** correction — corrects: observed: on 27 December 2026 after the server start at 20:08 no message between agents reached a running session for more than 15 minutes, each send ended with a timeout after 30 seconds, and after the start at 19:07 the first messages arrived about 2 minutes late — surface: agent server, messages between agents

## Three questions

1. **Harm removed, and how often:** after a start of the server no message between agents arrives until all stored messages have been read once. On 27 December 2026 this took about 2 minutes after the start at 19:07. After the start at 20:08 no message arrived for more than 15 minutes, and every send ended with a timeout.
2. **Smallest change:** one place in the one file that delivers messages: the list of the waiting reports is there at once and fills itself when the read is over. No letter waits for it any more.
3. **Left out on purpose:** the read itself, which other parts still need after a start. Also the questions for the inbox and for the numbers, which read all messages each time they are asked.

## What is known and what is inferred

- Known: a report that was waiting before the start does not come with a letter that arrives while the read still runs. It comes with the next letter after the read, or at its own time, at the latest an hour after it was sent, as before.
- Known: only a waiting report whose own hour has come still waits for the read, so that it takes the other waiting ones along as before. Nobody waits for such a report, and it asks nothing.
- Known: reports of after the start are on the list at once and come with the next letter, also while the read still runs.
- Known: if the read fails, one line in the log says so and the next letter starts it again. Before, that letter was typed without its reports.
- Not changed: whoever asks for the inbox or the numbers of all messages still waits for a read of its own.
- Not measured: the effect on the running server. It is looked at in the first start after the installation.

## What changes

- `src/messaging/MessageRouter.ts`: `heldReportIds` gives back the list at once. The first call starts the read in the background, and what it finds joins the list. A report that was itself waiting, and that the regular retry now brings, first lets that read finish.

## 1. Over-block

Nothing is refused that was allowed before.

## 2. Under-block

A letter that arrives while the read still runs does not bring the reports of before the start along.

## 3. Level-of-abstraction fit

In the router itself, the one place that keeps this list.

## 4. Signal vs authority compliance

No permission is touched. Each report is still read again and checked for its session, its state and its time before it is typed.

## 4b. Judgment-point check

Nothing is judged. The change removes a wait.

## 5. Interactions

The read and a letter may run at the same time. A report found by the read that was typed meanwhile is read again before it is typed, seen to be finished, and leaves the list; so none is typed twice. The claim that stops two deliveries of one message stays as it is.

## 6. External surfaces

None.

## 6b. Operator-surface quality

Nothing to do and nothing to set.

## 6c. Delight the user

Messages between agents arrive at once, also just after a start.

## Self-action
none. The same read as before runs after a start, and nothing waits for it.

## Simplest robust route
simplestRobustRoute: Required outcome: a message to a running session arrives at once after a start, however many messages are stored. Switching the waiting of reports off is out: it was wanted, and the setting 0 did not end this wait. Failure prevented: agents that cannot reach each other after a start. Guard: a test holds the read back and sends a letter, a report and another letter meanwhile.

## 7. Multi-machine posture
machine-local BY DESIGN: Each machine delivers to its own sessions with its own list. Reason: machine-local by nature, since the list names messages that wait on this machine.

## Team posture
Who may see: unchanged. Who may act: unchanged.

## 8. Rollback cost
Revert the commit. Nothing is stored.

## Seen before

- **Searched:** every place that uses the list of waiting reports, and every other wait for the first read after a start
- **Found:** two places, sending a letter and keeping a report; both are repaired by the one change
- **Differs:** the other parts that need the read run on their own in the background and hold nobody up.

## Constitution check

Checked again on 27 December 2026 after the last line was added, with three notes. The first asks for a brake when the read fails again and again: a letter starts it again only when none runs, before the change the same read was started again by each letter too, and nothing waits for it now. The second says that a report whose own hour has come still waits for the read, so its longest wait is not certain: that is so, and it was so before this change; the report asks nothing, nobody waits for it, and the read ends by itself. The third asks for a judgment instead of the one hour that a report waits at most: that hour is not part of this change, and the owner can set it.

## Second-pass review

**Reviewer:** Ladder Operations (non-author), code read before the seal: PASS on 27 December 2026, again after the last line was added. Read in the code: each report is read again before it is typed and leaves the list unless it still waits, so a report that the read finds late is not typed twice; a failed read writes one line and the next letter starts it anew; only a report that was itself waiting lets the read finish, and only the regular retry brings it, so new letters go at once.
