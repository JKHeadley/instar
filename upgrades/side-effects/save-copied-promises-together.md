# Computers save small changes to copied promises together: side effects

**Change class:** correction — corrects: observed: small changes repeatedly rewrote a whole list of promises — surface: the local copy of another computer’s promises

Tier 1. Runtime file: src/core/CommitmentsSync.ts and src/server/AgentServer.ts. Test file: tests/unit/CommitmentsSync.test.ts, tests/integration/commitments-sync-roundtrip.test.ts and tests/e2e/commitments-api-lifecycle.test.ts.

- **Harm removed.** A small update to a promise on another computer made this computer rewrite the entire local copy of that list. Repeating that write puts unnecessary wear on the disk.
- **Smallest change.** Show incoming changes in memory immediately. Save ordinary changes together every half hour when needed, and save any that remain when the server stops. Leave out indentation when writing the file.
- **Left out on purpose.** If the computer holding the copy crashes while the original computer is offline, up to the last half hour of changes can be missing from the copy until the original reconnects. The same applies if shutdown is cut short before the server can save. On first contact only the first page of a long list is saved immediately. If disk writes keep failing, the file can stay older for longer.
- **Over-block and under-block.** An interrupted save interval can leave a restarted computer showing an older copy.
- **Failure.** A failed write is logged. The running server schedules another attempt in a minute. A failed final save may have no time to retry before exit.
- **Does the server wait?** Only the file waits. The half hour starts at load or the last successful write. Later pages do not extend the deadline.
- **Layer and authority.** The computer where the promise originated still controls it. The receiving computer holds a read-only copy. See docs/signal-vs-authority.md.
- **Multi-machine posture.** After a restart the receiving computer asks for changes from the position saved with its list. It needs the original computer online to catch up.
- **External surfaces.** There is no new setting, page or message. A failed save leaves a local warning.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation

## Seen before

- **Searched:** The receiving store, the server pull loop and the shutdown path.
- **Found:** The store already reads from memory and saves the list with its position.
- **Difference:** Only the timing and formatting of ordinary saves need to change. Shutdown now saves outstanding changes.

## Constitution check

One completed run on 1 January 2027 at 10:59 Pacific, 113 standards, 4 possible points. One changed the text, three are kept:

- **A lasting disk error can lead to many attempts (Capacity Safety):** changed in the text. One pending timer for each source limits how many saves wait, not how often a save is tried. The paper now says that the minute is a retry and not a limit, because each new page tries again too. Before this change every page already tried to write, so a disk error now brings at most one more attempt a minute.
- **A retry every minute without an end (No Unbounded Loops):** kept. The attempt is one local file, it stops with the first success and with the server, and each failure is written to the log. Giving up would leave the file old for good after the disk has recovered, and nobody would notice.
- **After a restart with the source offline the copy can lack its last changes (Cross-Machine Coherence Under Degraded Conditions):** kept, and named as a limit in the paper, the guide and the note for people. Nothing that was already saved disappears: the copy goes back at most to its last save, and the source still holds every promise. An orderly stop saves first, so the gap needs a crash or a stop that is cut off.
- **The half hour, and only the first page at once (Judgment Within Floors):** kept. These values decide only when a file is written, never whether the agent sees a change. Whether the second page of a first list holds something important cannot be known from its size or order; it is in memory at once and on disk with the next save. The values can be changed in one place if the measurement after installation speaks against them.

## Framework generality

The server handles these copies for every agent framework.
