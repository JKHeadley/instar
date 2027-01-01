# The health list shows when server memory stays high: side effects

**Change class:** correction — corrects: observed: sustained high server memory left no entry in the health list — surface: GET /health/degradations

Tier 1. Runtime file: src/monitoring/ResourceSampler.ts and src/data/awareness/server-memory-pressure.md. Test file: tests/unit/ResourceSampler.test.ts and tests/e2e/resources-summary-lifecycle.test.ts.

- **Harm removed.** The server recorded memory readings, but sustained high use left no entry in the health list. Finding the start of a rise meant looking through individual readings.
- **Smallest change.** Use the existing sampler to record one internal finding after two consecutive high readings. Mark it resolved when a reading returns to the limit or below.
- **Left out on purpose.** Sampling must already be enabled. This change neither frees memory nor restarts the server. While memory stays high, newer entries can push this one out of the visible list; it normally stays open in the stored history, which also keeps a limited number of entries.
- **Over-block and under-block.** A short rise that spans two checks can appear even if it falls soon afterwards. The entry alone triggers no action.
- **Failure.** A missing or invalid memory value breaks the sequence. It leaves an open finding unresolved.
- **Does the server wait?** The sampler waits for its next scheduled reading. The interval can be longer when the agent is idle.
- **Layer and authority.** The sampler records an observation. It cannot order a restart or change which work runs. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each server uses the physical memory of its own computer. Memory held by child sessions does not enter this comparison.
- **External surfaces.** The existing GET /health/degradations response shows the entry. The reporter also logs it locally.
- **Rollback.** Revert the commit. No migration or state repair.
- LIVE: on with the installation where resource sampling is enabled

## Seen before

- **Searched:** The sampler, health list and saved event history.
- **Found:** The sampler already records server memory. The reporter can save internal findings without forwarding them.
- **Difference:** The sampler now uses that reporter for sustained high memory.

## Constitution check

One completed run on 1 January 2027 at 11:07 Pacific, 113 standards, 3 possible points, all kept with reasons:

- **The limit of 8 GiB or one third of the memory (Judgment Within Floors):** kept. The comparison only writes one line into a list. It stops nothing, asks for nothing and sends nothing, so a limit that is too high or too low cannot do harm. Every reading stays in the resource record, where slow growth below the limit can be read and judged as before.
- **Two readings to open, one to close (Judgment Within Floors):** kept. One reading alone would note every short spike. A dip to the limit closes the entry, and the next two high readings open a new one with its own start time. Both stay in the history, so a rise that comes and goes shows as several entries and does not get lost.
- **The entry can leave the visible list while memory stays high (Close the Loop):** kept, and named as a limit in the paper and in the note for people. The list shows the newest entries of all kinds and worked that way before. The entry normally stays open in the stored history, which drops the oldest entry of the most frequent kind first, and its end is written there when memory falls. If it was lost there too, the next pair of high readings after a recovery opens a new one; a case shows it. It is left out of the daily digest on purpose: this change is not meant to send anything.

## Framework generality

The comparison runs in the server regardless of which agent framework is active.
