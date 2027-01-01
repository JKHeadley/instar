- **Harm:** A small update to a promise on another computer made this computer rewrite the entire local copy of that list. Repeating that write puts unnecessary wear on the disk.
- **Smallest change:** Show incoming changes in memory immediately. Save ordinary changes together every half hour when needed, and save any that remain when the server stops. Leave out indentation when writing the file.
- **Left out on purpose:** If the computer holding the copy crashes while the original computer is offline, up to the last half hour of changes can be missing from the copy until the original reconnects. The same applies if shutdown is cut short before the server can save. On first contact only the first page of a long list is saved immediately. If disk writes keep failing, the file can stay older for longer.

# Side-Effects Review — Group: computers save small changes to copied promises together

**Version / slug:** `group-save-copied-promises-together`

**Change class:** correction — corrects: observed: small changes repeatedly rewrote a whole list of promises — surface: the local copy of another computer’s promises

## Summary of the change

Each source computer has its own save deadline. Later updates share it. The list and the position from which to resume are saved together by replacing the file in one step.

## Composition

The single member is upgrades/side-effects/save-copied-promises-together.md, with its plain record upgrades/side-effects/save-copied-promises-together.eli16.md and its release fragment upgrades/next/save-copied-promises-together.md.

## Decision-point inventory

Save the first page immediately. When the source starts a new history, save the reset and each page of the rebuild immediately. Keep previous entries until the rebuild finishes. Save late arrivals immediately during shutdown.

## 1. Over-block

No request waits for the half-hour timer. Immediate writes still run synchronously.

## 2. Under-block

A disk failure can leave the saved position further behind. The running agent keeps the newer copy in memory.

## 3. Level-of-abstraction fit

Simplest sound route: The existing store already holds the current list and its position together. It can save both without changing how the computers communicate.

## Framework generality

The server handles these copies for every agent framework.

## 4. Signal and authority

The computer where the promise originated still controls it. The receiving computer holds a read-only copy. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The file keeps its existing format and temporary replacement path. The design page describes that path and stays right; it says nothing about when a file is written. A successful immediate save cancels any pending save for that computer.

## 6. External surfaces

There is no new setting, page or message. A failed save leaves a local warning.

## 7. Multi-machine posture

After a restart the receiving computer asks for changes from the position saved with its list. It needs the original computer online to catch up.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

A burst of ordinary updates can share a save while each update remains visible as it arrives. Without the change, six planned cases fail. A burst rewrites the file repeatedly and the first page includes indentation. A failed first save leaves the copy invisible and a timed failure gets no warning or retry. The restart and shutdown cases find the later position already on disk before the scheduled save.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Each source has at most one pending timer. Success clears it. Persistent failure schedules further retries while the process runs. Another incoming page can trigger an earlier attempt, so the minute is a retry and not a limit.

## Evidence pointers

tests/unit/CommitmentsSync.test.ts, tests/integration/commitments-sync-roundtrip.test.ts and tests/e2e/commitments-api-lifecycle.test.ts. Without the change, six planned cases fail. A burst rewrites the file repeatedly and the first page includes indentation. A failed first save leaves the copy invisible and a timed failure gets no warning or retry. The restart and shutdown cases find the later position already on disk before the scheduled save.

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

## Second-pass review

**Reviewer:** echo-machine-stewardship, a session that did not write the code, on 1 January 2027

**Verdict:** PASS on the code

1. Every incoming page still changes the list in memory at once, and every reader uses that list. Only the file waits.
2. The list and the position from which to resume stand in the same file and are saved together. After an interrupted stop the next pull starts from the older position and brings the missing entries again. The round-trip case shows this over a real signed request.
3. A page of a rebuild is saved at once, also when the earlier copy was empty. After a restart a long rebuild goes on from its last page.
4. The deadline starts at the last successful save. Later pages do not move it, so a busy source cannot put it off for ever.
5. A first save that fails leaves no file. The list names such a copy from its pending save, so it stays readable.
6. The server stops the store first when it shuts down. A page that arrives after that is saved at once.
7. Known limits, accepted: after a crash while the source is away, the last half hour is missing until the source returns. A shutdown cut off before this step leaves the same gap. Of a long first list only the first page is saved at once. With a lasting disk error each new page tries again, and the file falls further behind.
