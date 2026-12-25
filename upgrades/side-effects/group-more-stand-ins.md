# Side-Effects Review — Ten More Test Files Start Stand-in Programs the Mac Already Knows

**Version / slug:** `group-more-stand-ins`
**Change class:** correction — corrects: observed: on 25 December 2026 ten test files made macOS scan 47 new program files in one pass on the Mini, and in a full run on the M5 each scan waits for an answer from Apple — surface: these tests start a stand-in that macOS already knows

## What this change holds

Harm. These ten files write a new shell program for each case and start it. macOS checks each one at its first start and asks Apple about it, one after another for the whole machine. In one pass on the Mini these files cause 47 such scans.
Smallest change. They write the same texts through `tests/helpers/standInScript.ts`, which exists for this. In three files the text is Node code; it now lies in a file beside a one-line shell stand-in that hands over to Node. The texts are unchanged.
Left out. Files where a trial showed no gain (`reply-scripts-vault-fallback`, `codex-exec-json-spawn`, `agent-worktree-reclaim-live`), one stand-in written in Node in `worktree-runtime-readiness`, and `cloudflare-bin-path`, which moves and reads its own stand-in. No program under test changes.

## Decision points

None is added. Only test files change.

## Over-block and under-block

The cases and what they expect are unchanged. The arguments, `$0`, the input and the exit code of a stand-in are the same as before.

## Failure modes

If the common script is missing or was changed, the helper stops the test with a clear error. A stand-in now has a second file beside it (`.body`); it lies in the temporary folder of the case and goes with it. The same holds for the Node text (`.cjs`) of three files.

## Self-action

None.

## Class-Closure Declaration

`unbounded-self-action`: n/a, only test files change and no action is added.

## Signal vs authority

Unchanged. The change adds no check and no permission.

## Multi-machine posture

machine-local BY DESIGN: only test files change; they run on whichever machine tests a change and store nothing.

## Team posture

There is no new permission.

## Rollback cost

Reinstall the previous version. Nothing is stored.

## Seen before

- **Searched:** the history of main for the helper and these files, the open pull requests, and the finished packages of the other sessions.
- **Found:** #5018 of 23 December added the helper. S823 moves 21 unit test files to it, S824 six integration and end-to-end tests, S826 four more and one line of the helper. None of them changes one of these ten files.
- **Differs:** the same repair for the next files on the list. Each file was read for the three things the helper is not made for: copying, moving or checking the stand-in itself.

## Constitutional review

One run, 112 standards, no finding. *Structure beats Willpower* fits: the tests use the shared helper that exists for this.

## Second-pass review

**simplestRobustRoute** Outcome: test runs depend less on the internet line of the test machine. Failure prevented: waiting for checks of new files, and cases that fail because a program starts late. The other route, switching the check off for the test account, changes a protection of the machine and is not ours to decide here. Cost: none known. Guard: the helper has its own cases.

**Reviewer:** Ladder Operations, who did not write this change, read all ten test files on 25 December 2026: every text of a stand-in is the same, only the way of writing it changed, and no stand-in is copied, moved or inspected.
