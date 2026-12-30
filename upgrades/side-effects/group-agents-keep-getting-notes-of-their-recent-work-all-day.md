- **Harm:** while an agent works, a small model writes a short note of its recent work, so that the agent finds its place again when its context is shortened. The note writer has a daily ceiling. On a server that ran for hours without a restart the ceiling was used up in the night, and every note stopped until the next restart. Agents then continued with old notes.
- **Smallest change:** two numbers: the ceiling for all conversations together goes from 4 to 80 million estimated input tokens a day, the one for a single conversation from 400,000 to 4 million.
- **Left out on purpose:** how often a note is written, what it holds, the hold-back when an account is short, and the way the ceiling is counted: over the last 24 hours, in memory, so that a restart begins at zero.

# Side-Effects Review — Group: agents keep getting notes of their recent work all day

**Version / slug:** `group-agents-keep-getting-notes-of-their-recent-work-all-day`

**Change class:** correction — corrects: observed: on 30 December 2026 no conversation got a new note of its recent work for more than five hours, because the daily ceiling of the note writer was used up — surface: DEFAULT_LAYER_BUDGET

## Summary of the change

DEFAULT_LAYER_BUDGET: perTopicDailyInputTokens 400,000 to 4,000,000, componentDailyInputTokens 4,000,000 to 80,000,000. The builders of the longer summaries share this ceiling. No logic changes.

## Composition

The single member is upgrades/side-effects/agents-keep-getting-notes-of-their-recent-work-all-day.md, with its plain record upgrades/side-effects/agents-keep-getting-notes-of-their-recent-work-all-day.eli16.md and its release fragment upgrades/next/agents-keep-getting-notes-of-their-recent-work-all-day.md.

## Decision-point inventory

None. The ceiling was there; only its height changes.

## 1. Over-block

Less than before: notes were refused in ordinary use.

## 2. Under-block

A runaway is stopped later than before: at about two hundred notes in one conversation, or at 80 million tokens in all.

## 3. Level-of-abstraction fit

Simplest sound route: the one place that holds the ordinary ceilings.

## Framework generality

The notes are written for claude-code and codex-cli conversations alike. The ceiling is the same for both.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

The hold-back when an account is short works before and after, on its own.

## 6. External surfaces

None. The page that shows the state of the notes shows the new ceilings by itself.

## 7. Multi-machine posture

Each computer counts for itself, as before.

## 8. Rollback cost

Revert the commit.

## Conclusion

The new ceiling lies clearly above the need measured on three days. That the notes really go on through a night without a restart is looked at after the installation. On the computer where it was seen the last note was written at 02:06 Pacific on 30 December 2026 and the next restart came at 07:32. In between the note writer made no model call, and nothing was held back because of an account. The calls since the restart before had come close to the old ceiling. The need of the three days before, longer summaries included, was between about a third and a little over half of the new one.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. The ceiling is the end of any loop here, and it stays.

## Evidence pointers

tests/unit/context-layer-cadence.test.ts. On the computer where it was seen the last note was written at 02:06 Pacific on 30 December 2026 and the next restart came at 07:32. In between the note writer made no model call, and nothing was held back because of an account. The calls since the restart before had come close to the old ceiling. The need of the three days before, longer summaries included, was between about a third and a little over half of the new one.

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

## Second-pass review

**Reviewer:** Token Pacing, another session than the builder. The change was built by Context Budget.

**Verdict:** PASS on the numbers of this version, on 30 December 2026. The first version, with 40 million, did not pass.

1. First version refused: the builder had measured the short notes only. The longer summaries share the ceiling, so 40 million could have stopped the notes again on a busy day.
2. The reviewer named 80 million together and 4 million for a single conversation. This version holds exactly these two numbers.
3. The ceiling counts an estimate, characters divided by four, which is lower than what a model charges.
4. The reviewer judged that a runaway which fills the ceiling every day stays a small part of the subscription that carries it.
5. The reviewer read the running code and the order, not the two heads, and asked for no second reading. The one test that belongs to the change is judged by its runs, which are named in this record.
