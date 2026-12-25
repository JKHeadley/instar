# The last words of a job are found whatever its folder is called: side effects

**Change class:** correction — corrects: observed: on 2026-12-25 a report (4fc3e854) says that the last words of a job and its attention lines are lost when the folder name contains an underscore — surface: src/core/FrameworkSessionStore.ts

Tier 1. Runtime file: src/core/FrameworkSessionStore.ts. Test files with the new cases: tests/unit/FrameworkSessionStore.test.ts and tests/unit/jobTranscriptEvidence.test.ts.

- **Harm removed.** If the folder of an agent or project has an underscore, a space or another special character in its path, the server looks for the Claude transcript in a folder that does not exist. The last words of a job are lost, and with them the lines that ask for attention or hand work over. One report came in on 25 December 2026.
- **Smallest change.** One line. The server names the folder as Claude Code does: every character that is not a letter or a digit becomes a hyphen. Two other places in the program already do it this way.
- **Left out on purpose.** The other places that build such a folder name by a rule of their own (listed below). The report does not name them, and none of them writes what this function reads.
- **Tests that follow.** Five other test files and two test fixtures built the folder from a temporary path by the old rule. They use the new one, else they would fail on a machine whose temporary path has an underscore. The fixtures are tests/fixtures/feedbackExecuteHarness.ts and tests/fixtures/fake-claude-headless.mjs; every test that uses them is in the test list.
- **Places left with a rule of their own.** Slash and dot only: TopicResumeMap, credentialSweeper, SessionRecovery (twice), attributionScope, RuntimeOriginObserver and PostUpdateMigrator. Slash only: CompactionSentinel, RateLimitSentinel, TriageOrchestrator and ThreadResumeMap. They look into the folders of Claude Code itself, and this change makes none of them worse.
- **Over-block and under-block.** Nothing is blocked. A path of letters, digits, slashes and dots gives the same name as before.
- **Failure.** If the record is not there, the function behaves as before.
- **Layer and authority.** No decision changes. See docs/signal-vs-authority.md.
- **Multi-machine posture.** Each machine reads its own transcripts, as before. Nothing is sent, and the same rule holds on macOS, Linux and Windows.
- **External surfaces.** None.
- **Rollback.** Revert the commit. No migration or state repair.

## Seen before

- **Searched:** the history of src/core/FrameworkSessionStore.ts, all places that turn a path into a transcript folder, and open changes that touch the file.
- **Found:** the memory picker and the turn receipts already replace every special character. This function kept an older rule with only the slash and the dot.
- **Differs:** nothing new is invented; the older place follows the rule of the newer ones.

## Constitution check

One completed run, 112 standards, one possible point: the failure was shown only by the name of the folder, not through the path that really reads the record.

Answered by one more test case. It stores a record in the folder that Claude Code would use for a project with an underscore and a space, and asks the function that delivers the last words of a job. Without the repair it gives nothing; with it, the words come out. The source did not change after the check.

## Framework generality

The change concerns transcripts of claude-code only, because only Claude Code names its folders this way. The ways for codex-cli and gemini-cli stand in the same file and are unchanged.
