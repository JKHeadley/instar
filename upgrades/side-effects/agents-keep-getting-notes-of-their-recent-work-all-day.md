# Agents keep getting notes of their recent work all day: side effects

**Change class:** correction — corrects: observed: on 30 December 2026 no conversation got a new note of its recent work for more than five hours, because the daily ceiling of the note writer was used up — surface: DEFAULT_LAYER_BUDGET

Tier 1. Runtime file: src/monitoring/contextLayers/layerCadence.ts. Test file: tests/unit/context-layer-cadence.test.ts.

- **Harm removed.** While an agent works, a small model writes a short note of its recent work, so that the agent finds its place again when its context is shortened. The note writer has a daily ceiling. On a server that ran for hours without a restart the ceiling was used up in the night, and every note stopped until the next restart. Agents then continued with old notes.
- **Smallest change.** Two numbers: the ceiling for all conversations together goes from 4 to 80 million estimated input tokens a day, the one for a single conversation from 400,000 to 4 million.
- **Left out on purpose.** How often a note is written, what it holds, the hold-back when an account is short, and the way the ceiling is counted: over the last 24 hours, in memory, so that a restart begins at zero.
- **Over-block and under-block.** More tokens can be used on days without a restart, on the subscriptions that are used already.
- **Failure.** If the new ceiling is reached as well, the notes stop as before and are counted as deferred.
- **Does the server wait?** None.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each computer counts for itself, as before.
- **External surfaces.** None. The page that shows the state of the notes shows the new ceilings by itself.
- **Rollback.** Revert the commit.
- LIVE: after the installation: the notes go on through a day without a restart; the ceiling stands on /context-budget/layers

## Seen before

- **Searched:** the uses of the ceiling, its tests, and earlier changes to the note writer.
- **Found:** the ceilings date from a time when notes were written far less often; a later change let the notes follow the work.
- **Differs:** that change did not touch the ceilings.

## Constitution check

One completed run, 113 standards, five possible points, answered here. The code stays; two texts were corrected.

- **Two fixed ceilings instead of judgment (two points).** This change adds no ceiling. It raises the two that exist, twenty and ten times, because they refused ordinary work. The new height comes from the need of three days, measured together with the longer summaries, with room above it. Whether a fixed ceiling is needed at all is not decided here.
- **Would a server that runs long enough stop again?** No. The count covers the last 24 hours and old entries fall out of it; a restart only empties it earlier. The first text of this record said this wrongly and is corrected.
- **Is it shown under real work?** Not yet. The case plays a full day, and the measured need lies below the ceiling. The conclusion now says that the real night is looked at after the installation.
- **The simplest route.** Two numbers. Another way of counting would not help: the count is right, the ceiling was too low for a real day.

## Framework generality

The notes are written for claude-code and codex-cli conversations alike. The ceiling is the same for both.
