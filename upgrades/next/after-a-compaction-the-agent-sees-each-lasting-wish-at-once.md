# After a compaction the agent sees each lasting wish at once

<!-- bump: patch -->

## What Changed

After a compaction a Claude Code session gets a second text of at most 8,000 characters beside the short one: one line for each lasting message of the operator that the short text does not show, newest first, in the operator's own words. The recorder's existing call chooses the words (at most 300 characters) and drops them when it finds that they leave out something that matters, and the store keeps only where they stand in the message. A small hook of its own (`lasting-words.mjs`) prints the text; updating agents get its settings entry once. The recovery block no longer repeats identity lines that stand word for word in the project's CLAUDE.md.

## What to Tell Your User

After a long conversation I now see your lasting wishes at once, in your own words, instead of only being told where to read them.

## Summary of New Capabilities

None. This is a correction of what an agent sees after a compaction.

## Evidence

On copies of three real long conversations the share of the operator's lasting decisions seen at once rose from fewer than half to more than four fifths. New cases stand in `tests/unit/standing-packet-hook.test.ts`, `tests/unit/context-layer-user-corpus.test.ts`, `tests/unit/recovery-output-fit.test.ts` and `tests/unit/referent-stub-contract.test.ts`.
