# Side-Effects Review — Stand-in Programs Inside Our Source Tree Are Known to the Mac Too

**Version / slug:** `group-desktop-stand-ins`
**Change class:** correction — corrects: observed: on 25 December 2026 four test files made macOS scan 89 new program files in one run on the Mini, and in a full run on the M5 each scan waits for an answer from Apple — surface: these tests start a stand-in that macOS already knows

## What this change holds

Harm. These four files write a new program for each case and start it; macOS checks each one at its first start and asks Apple about it, one after another for the whole machine. They are the largest ones that the helper for this (`tests/helpers/standInScript.ts`) could not serve: it always deletes the old file first, and in a folder of the source tree the deletion is refused, even when there is nothing to delete.
Smallest change. The helper deletes only when the file exists. The three desktop tests then start their Node text through a shell line, and the commit hook of the fourth becomes a known script. The texts themselves are unchanged.
Left out. Other stand-ins in Node or Python stay as they are; each of them causes few questions. No program under test changes.

## Decision points

None is added. Only test files change.

## Over-block and under-block

The cases and what they expect are unchanged. The pretend desktop program is now started by `/bin/sh`, which replaces itself with Node (`exec`), so the process number, the pipes, the arguments and the exit code are those of Node, as before.

## Failure modes

If a stand-in exists already, the helper deletes it as before, and inside the source tree the guard refuses as before. The two extra files of a desktop stand-in (`.body`, `.mjs`) are removed with it at the end of each case. One limit: the stand-in of a desktop test lies in the checkout and the common script in the temporary folder, and a hard link needs both on one disk. That is so on every machine we test on; elsewhere these three files fail with a clear error.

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
- **Found:** #5018 of 23 December added the helper. S823 moves 21 unit test files to it and S824 six integration and end-to-end tests; neither changes the helper. The desktop tests start their program once ahead of time so that no timed call pays for the first start; the first start itself remained.
- **Differs:** those files could use the helper as it is. These four could not, and this change removes the reason.

## Constitutional review

One run, 112 standards, one finding: no agent state in folders that macOS protects, such as Documents.
- **Answer:** a misreading of the word "protected" in the text that was checked. It meant folders where our own source tree guard refuses deletions (`dist/native` and a test repository in the temporary folder), not folders protected by macOS. The wording is now "inside the source tree". The place of the files does not change: the desktop program accepts a helper only from `dist/native`.
- *Structure beats Willpower* fits: the shared helper serves these places itself, and the guard is no weaker.

## Second-pass review

**simplestRobustRoute** Outcome: test runs depend less on the internet line of the test machine. Failure prevented: waiting for checks of new files, and cases that fail because a program starts late. The other route, letting the helper pass a permission to the guard, would give a test helper the right to delete in the source tree. Cost: none known. Guard: the helper has its own cases, and `instar-worktree-create` fails if the helper deletes inside the source tree again.

**Reviewer:** Ladder Operations, who did not write this change, read the helper and all four test files on 25 December 2026: an existing file is deleted through the same guard as before, and the texts and expectations are unchanged.
