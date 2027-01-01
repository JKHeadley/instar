# Side-Effects Review — The server answers while an old spare copy of the program is removed

**Version / slug:** `group-the-server-answers-while-an-old-spare-copy-of-the-program-is-removed`

**Change class:** correction — corrects: observed: after an update the server answered nobody for some seconds, once for much longer, while it removed the older spare copy of the program — surface: the server

## Three questions

1. **Harm removed, and how often:** after an update the server keeps a spare copy of the new version and removes the older one. It removed the whole folder in one call that blocks everything else. With a busy disk a server once answered nobody for much longer than the usual few seconds because of that: not the app, not the chats, not the other computers.
2. **Smallest change:** the removal uses the function that already exists for large folders in a running server and works one file at a time. Because a restart can now fall into the middle, the record notes that the folder is being emptied, the owner mark goes last, and the next pass finishes the removal.
3. **Left out on purpose:** - Making the copy. It already works file by file.
- Other removals in one call. The recorded standstills of the last days were looked through: only the removal of the spare copy filled one, the others are small folders.

## What is known and what is inferred

- The removal as a whole takes longer than before, because it leaves room for other work.
- If the pass loses its lock or runs out of its time in the middle, the rest of the folder stays until the next pass, which is some hours later or after the next start.
- The lock is asked before each package, not before each file. If it is lost in the middle of a package, that one package is still removed. It lies in a folder of our own under a name nobody else uses.
- The tests show that other work runs during a removal and that an interrupted one is finished. They do not show how quickly a real server with a busy disk answers meanwhile. The pauses are counted after the installation.

## What changes

- **The spare copy** (`src/core/HeldInServiceCopy.ts`): the three places that remove a folder of its own (an older copy, an older copy after a restart, an unfinished copy) now empty it in small steps: first the packages one by one, then the rest, the owner mark last. Before each package it checks that the lock is still its own and that the time is not used up. A stop leaves the record as it is.
- **After a restart**: a folder whose removal had begun may have lost its package file. Place, folder number and owner mark then decide. A package file that is there and differs still keeps the folder.
- **The status page data**: a copy that is being removed is no longer listed as a copy.
- **The design page** (`docs/specs/held-in-service-copy.md`) and its plain explanation say the same.

## 1. Over-block

None. What is kept, when a copy is replaced and every check before a removal stay as they were.

## 2. Under-block

None known.

## 3. Level-of-abstraction fit

In the module that owns these copies, at the one place that removes them.

## 4. Signal vs authority compliance

No permission is touched. Only a folder that this module made itself is removed, after the same checks as before.

## 4b. Judgment-point check

None. No new limit: the lock and the time of a pass are the existing ones. Measure: on a throwaway copy of a whole installation, other work ran all the time during the removal; the longest pause was a small fraction of a second, where the old way paused for the whole removal.

## 5. Interactions

The helper that restores a program reads only folders under two known names. The older copy is renamed to another name before the first file goes, as before, so a half-removed copy is never offered. The new case would fail without that.

## 6. External surfaces

None.

## 6b. Operator-surface quality

No operator surface: nothing the owner sees or taps changes.

## 6c. Delight the user

The server keeps answering while it tidies up after an update.

## Self-action
unbounded-self-action: bounded. One removal for each replaced copy; an interrupted one is taken up again only by the regular pass, under the same lock and within its existing time.

## Simplest robust route
simplestRobustRoute: The change rests on the standard No Silent Degradation: a stop in the middle is named in the journal and the record keeps the folder until it is gone. Required outcome: other work runs while an older copy is removed, and a half-removed folder is never taken for a copy. Failure prevented: a server that answers nobody after an update. Guard: cases for a second pass during the removal, for a lost lock, and for a restart with the package gone, with only the owner mark left, with another owner mark and with another package.

## 7. Multi-machine posture
machine-local BY DESIGN: Each computer removes its own older copy. Nothing is shared. Reason: the copy is a folder on that computer and serves to restore the program there.

## Team posture
Who may see: the same people as before; the status data stays behind the same sign-in and only leaves out a copy that is being removed. Who may act: nobody new; no person starts or stops a removal. Default: on for every server that keeps a spare copy, as before. Shared: nothing, each computer has its own copy.

## 8. Rollback cost
Revert the commit. One optional field, `emptying`, in the record `state/held-in-service-copy.json`. The older program ignores it. Undone in the middle of a removal, the older program would keep the rest of that one folder instead of removing it.

## Seen before

- **Searched:** the landed changes and orders about the spare copy and about a server that stands still
- **Nearest record:** the landed change that lets the next pass remove a half-finished copy, with the owner mark last
- **Found:** it covers a copy that was not finished, not the removal of an older one, and it still removes in one call
- **Differs:** all three removals go in small steps, and an interrupted removal is finished

## Constitution check

One run was completed on 31 December 2026, 16:31, with 113 standards checked. Five remarks:

- **Verify the State, Not Its Symbol:** kept. Only a folder whose removal had already begun after the full test is meant, and its place, its folder number and its owner mark must still fit. If the package file cannot be read for another reason, that is still our own folder on its way out.
- **Structure beats Willpower:** kept, and now named under the known limits. The lock is asked before each package. In the middle of one package the rest of that package still goes. The record is cleared after the removal as before.
- **Judgment Within Floors:** kept. The time of a pass is the existing limit. It ends a pass before another program may take its lock for abandoned. What is left is removed by the next pass.
- **Bug-Fix Evidence Bar:** right, and taken. The paper now says what the tests do not show; the pauses are counted after the installation.
- **An Instar Agent Always Serves a Team:** taken. The paper now names who sees, who acts, the default and that nothing is shared.

No line of the program changed after the run.

## Second-pass review

**Reviewer:** Reader: Safe Build Updates, a session that did not write this change. PASS on the code, 31 December 2026, on head 4fb2db57. Read whole: source, design page and tests. Before building, the reader named four points to keep (another name first, an interrupted removal finished later, the owner mark last, the lock asked during the removal); all four are in. At the first reading the reader found one gap: a removal taken up after a restart did not note that it had begun, so a second interruption would have left the folder for good. It was closed with one line and a case of its own. The reader also tried the removal on a throwaway copy of an installation: other work ran during it. After this reading only the plain explanation of the design page was extended; and one test case was rewritten so that it waits for everything it starts; the source is the same.
