# Side-effects review: ladder entry for meetingTranscript

## What changes
One line is added to `src/data/feature-ladders.json`: a `ladder` entry with id `meetingTranscript`, flag `meetingTranscript.enabled`, final `default-on`, risk `standard` and tracking `needed`. It has one fleet rung with a 14-day soak, advance by code, and two jsonl-log metrics read from `logs/feature-evidence.jsonl`: at least 2 fired rows, and an error ratio of 0.

## Why
`docs/specs/meeting-transcript-analysis-skill.md` names `- **ladder:** meetingTranscript`. The ladder coverage test (`tests/unit/feature-ladders-coverage.test.ts`, "every spec that names a ladder names a real entry") failed because no such entry existed. The numbers come from the spec's own maturation plan.

## Side effects considered
- **Runtime:** none today. The feature isn't built yet, so nothing reads this flag and the maturation board shows the entry as tracking-needed with no evidence. No route, config default, migration or hook changes.
- **The maturation board:** it gains one row in the needed state. Its reader treats a missing evidence log as no samples, never as a pass.
- **Accuracy:** the plan text says plainly that this is a spec-only entry and that the build must write the evidence rows. A later build that measures differently should edit this entry, not add a second one.
- **Rollback:** delete the line.

## Tier
Tier 1: one data line, no code, no capability and no migration.

## Tests
feature-ladders-coverage, MaturationLadder and feature-delivery-completeness pass.

## Second-pass review

**Reviewer:** fresh independent reviewer subagent (Claude Sonnet 5.5), neither the author nor the 27 November dissenter, given no author context (only the head and the earlier dissent text), read-only, 2026-11-29 19:57 PT.
**Reviewed head:** 19ae4c4c6 (this commit adds only this record and its trace).
**Independent read: concur.**

Both points of the 27 November dissent (on head 4e214bb7f6) are resolved. The spec's frontmatter now reads `approved: true` with a recorded basis, and agent self-approval is allowed because the PR touches no CODEOWNERS path. The PR carries no labels, and no "do-not-merge" marker remains in its files. It is distinct work: main has no meeting-transcript skill. The ladder change against main is exactly one added line (the `meetingTranscript` entry), so main's newer entries are intact, and the entry is dark (nothing reads its flag yet). The three-dot diff is 10 files, all additions apart from that one ladder line, with no deletions. The spec keeps meeting content out of git, uses 0600/0700 permissions, has an erase route, treats transcript text as data, and bounds spend. No blocking issue.

Non-blocking: the ladder entry has only a `fleet` rung, while the spec says the feature is dev-gated and graduates "on the dev rung". The build should add a `dev-agent-live` rung or correct the wording.
