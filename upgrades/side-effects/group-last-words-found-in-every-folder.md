- **Harm:** if the folder of an agent or project has an underscore, a space or another special character in its path, the server looks for the Claude transcript in a folder that does not exist. The last words of a job are lost, and with them the lines that ask for attention or hand work over. One report came in on 25 December 2026.
- **Smallest change:** one line. The server names the folder as Claude Code does: every character that is not a letter or a digit becomes a hyphen. Two other places in the program already do it this way.
- **Left out on purpose:** the other places that build such a folder name by a rule of their own (listed below). The report does not name them, and none of them writes what this function reads.

# Side-Effects Review — Group: the last words of a job are found whatever its folder is called

**Version / slug:** `group-last-words-found-in-every-folder`

**Change class:** correction — corrects: observed: on 2026-12-25 a report (4fc3e854) says that the last words of a job and its attention lines are lost when the folder name contains an underscore — surface: src/core/FrameworkSessionStore.ts

## Summary of the change

The server builds the name of a Claude transcript folder the way Claude Code does. Tier 1, one line in one runtime file.

## Composition

The single member is upgrades/side-effects/last-words-found-in-every-folder.md, with its plain record upgrades/side-effects/last-words-found-in-every-folder.eli16.md and its release fragment upgrades/next/last-words-found-in-every-folder.md.

## Decision-point inventory

None added.

## 1. Over-block

None. Nothing is blocked.

## 2. Under-block

None. A record that was not found before is now found.

## 3. Level-of-abstraction fit

Simplest sound route: all readers of a Claude transcript ask this one function, so the rule is corrected once and all of them follow.

## Framework generality

The change concerns transcripts of claude-code only, because only Claude Code names its folders this way. The ways for codex-cli and gemini-cli stand in the same file and are unchanged.

## 4. Signal and authority

No authority changes. See docs/signal-vs-authority.md.

## 4b. Judgment-point check

No judgment is made. No model call is added.

## 5. Interactions

All readers of Claude transcripts that use this function now find records in such folders: the closing words of jobs, the check before a compaction, and the look whether a session can be resumed.

## 6. External surfaces

None.

## 7. Multi-machine posture

Each machine reads its own transcripts, as before. Nothing is sent, and the same rule holds on macOS, Linux and Windows.

## 8. Rollback cost

Revert the commit. No migration or state repair.

## Conclusion

The last words of a job are found in every folder. One report (4fc3e854), received on 25 December 2026 at 00:33 Pacific, with the cause read in the source.

## Class-Closure Declaration

`unbounded-self-action`: closure n/a. No new loop, timer or retry; a reading path is corrected.

## Evidence pointers

tests/unit/FrameworkSessionStore.test.ts and tests/unit/jobTranscriptEvidence.test.ts, and the report.

## Seen before

- **Searched:** the history of src/core/FrameworkSessionStore.ts, all places that turn a path into a transcript folder, and open changes that touch the file.
- **Found:** the memory picker and the turn receipts already replace every special character. This function kept an older rule with only the slash and the dot.
- **Differs:** nothing new is invented; the older place follows the rule of the newer ones.

## Constitution check

One completed run, 112 standards, one possible point: the failure was shown only by the name of the folder, not through the path that really reads the record.

Answered by one more test case. It stores a record in the folder that Claude Code would use for a project with an underscore and a space, and asks the function that delivers the last words of a job. Without the repair it gives nothing; with it, the words come out. The source did not change after the check.

## Second-pass review

**Reviewer:** Ladder Operations, a separate session that did not write the change

**Verdict:** PASS on the code, on 25 December 2026, by reading. It ran no tests.

1. No pair was found in which one side writes through this function and the other reads by the old rule.
2. The other places look into the real folders of Claude Code with a rule that was already wrong for names with an underscore. This change makes none of them worse.
3. The first list of left-out places was not complete; the record now names all of them.
4. The version without the repair differs only in the source file.
5. After this reading one more test case was added; the source is unchanged.
