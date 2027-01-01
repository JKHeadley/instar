- **Harm:** The server recorded memory readings, but sustained high use left no entry in the health list. Finding the start of a rise meant looking through individual readings.
- **Smallest change:** Use the existing sampler to record one internal finding after two consecutive high readings. Mark it resolved when a reading returns to the limit or below.
- **Left out on purpose:** Sampling must already be enabled. This change neither frees memory nor restarts the server. While memory stays high, newer entries can push this one out of the visible list; it normally stays open in the stored history, which also keeps a limited number of entries.

# Side-Effects Review — Group: the health list shows when server memory stays high

**Version / slug:** `group-record-sustained-server-memory-use`

**Change class:** correction — corrects: observed: sustained high server memory left no entry in the health list — surface: GET /health/degradations

## Summary of the change

The sampler compares resident bytes for the server alone against the lower of 8 GiB and one third of physical memory. It records the second high reading and the time of the first.

## Composition

The single member is upgrades/side-effects/record-sustained-server-memory-use.md, with its plain record upgrades/side-effects/record-sustained-server-memory-use.eli16.md and its release fragment upgrades/next/record-sustained-server-memory-use.md.

## Decision-point inventory

Both readings must strictly exceed the limit. Equality clears the sequence and resolves a retained entry.

## 1. Over-block

No request or session is blocked.

## 2. Under-block

Spikes between readings can go unseen. With sampling disabled or the finding ignored there is no new entry. Newer events can push the entry out of view while memory stays high.

## 3. Level-of-abstraction fit

Simplest sound route: The sampler already reads the resident memory of the server before adding session usage.

## Framework generality

The comparison runs in the server regardless of which agent framework is active.

## 4. Signal and authority

The sampler records an observation. It cannot order a restart or change which work runs. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

The server compares byte counts directly. No model decides whether to open or close the entry.

## 5. Interactions

The reporter records the entry as already reported. It skips feedback, automatic repair and direct notification. The daily digest excludes it.

## 6. External surfaces

The existing GET /health/degradations response shows the entry. The reporter also logs it locally.

## 7. Multi-machine posture

Each server uses the physical memory of its own computer. Memory held by child sessions does not enter this comparison.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The health list can show when a sustained rise began without sending a message. Without the change, five planned cases fail. Sustained high readings leave no entry, including on a smaller computer using the one-third limit. After restart there is no original entry to close. After newer events fill the list there is no saved resolution to read. In the last case, the old version leaves no stored finding to read.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. Further high readings do not add entries. After a restart the first usable reading checks for a saved open entry. A reading at or below the limit brings a retained entry back from disk before closing it, even if newer events filled the list. An unfinished pair starts over after restart.

## Evidence pointers

tests/unit/ResourceSampler.test.ts and tests/e2e/resources-summary-lifecycle.test.ts. Without the change, five planned cases fail. Sustained high readings leave no entry, including on a smaller computer using the one-third limit. After restart there is no original entry to close. After newer events fill the list there is no saved resolution to read. In the last case, the old version leaves no stored finding to read.

## Seen before

- **Searched:** The sampler, health list and saved event history.
- **Found:** The sampler already records server memory. The reporter can save internal findings without forwarding them.
- **Difference:** The sampler now uses that reporter for sustained high memory.

## Constitution check

One completed run on 1 January 2027 at 11:07 Pacific, 113 standards, 3 possible points, all kept with reasons:

- **The limit of 8 GiB or one third of the memory (Judgment Within Floors):** kept. The comparison only writes one line into a list. It stops nothing, asks for nothing and sends nothing, so a limit that is too high or too low cannot do harm. Every reading stays in the resource record, where slow growth below the limit can be read and judged as before.
- **Two readings to open, one to close (Judgment Within Floors):** kept. One reading alone would note every short spike. A dip to the limit closes the entry, and the next two high readings open a new one with its own start time. Both stay in the history, so a rise that comes and goes shows as several entries and does not get lost.
- **The entry can leave the visible list while memory stays high (Close the Loop):** kept, and named as a limit in the paper and in the note for people. The list shows the newest entries of all kinds and worked that way before. The entry normally stays open in the stored history, which drops the oldest entry of the most frequent kind first, and its end is written there when memory falls. If it was lost there too, the next pair of high readings after a recovery opens a new one; a case shows it. It is left out of the daily digest on purpose: this change is not meant to send anything.

## Second-pass review

**Reviewer:** echo-machine-stewardship, a session that did not write the code, on 1 January 2027

**Verdict:** PASS on the code

Read: the whole difference in src/monitoring/ResourceSampler.ts and the new agent note, with the lookup and the closing in src/monitoring/DegradationReporter.ts that it uses.

1. **The server alone is compared.** The value is the resident memory of this process, read before the sessions are added. A busy session cannot open the entry.
2. **Two readings in a row, strictly above the limit.** The limit is the lower of 8 GiB and one third of the computer's memory. Equal to the limit counts as good and starts the pair again.
3. **A missing reading proves nothing.** A zero, an invalid number or an unreadable total breaks the pair and leaves an open entry open. My first reading asked for this order: the computer's memory is checked before an open entry is looked up, so an unusable reading never touches the record.
4. **The entry closes at its source.** Newer events can push it out of the short list in memory. Before closing, the sampler looks it up again, so the entry on disk gets its end time. An earlier version closed only what was still in the list; that was repaired after my reading, with a case that fills the list.
5. **Nobody gets a message.** The entry is recorded only. The reporter returns before feedback and notices and leaves such entries out of its later round. A connected receiver counts zero in the test.
6. **It cannot disturb the sampling.** The comparison sits in its own guarded step. An error is noted and the reading is still stored.

Limits that stay: a rise between two readings is not seen. While memory stays high, newer events can push the entry out of the list a reader sees, though it is normally still on disk. An unfinished pair starts again after a restart.
