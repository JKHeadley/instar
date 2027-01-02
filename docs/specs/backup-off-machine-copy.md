---
title: "A copy of the agent off its machine that needs no outside account"
slug: "backup-off-machine-copy"
author: "echo"
parent-principle: "The User Experience Is the Product — Reachability, Responsiveness, and Coherence Are Sacred"
eli16-overview: "backup-off-machine-copy.eli16.md"
related-specs: "recommended-services.md"
status: "first part built"
---

# A copy of the agent off its machine

Owner: Echo. Second in the backup work order (`recommended-services.md`, Frontloaded Decisions).

## Problem statement

Same-machine snapshots don't survive losing the machine. Without GitHub, an agent's memory is gone with it.

## What is built: one copy a night on a second machine

`src/core/BackupSecondCopy.ts`. An agent with a second paired machine makes one snapshot in the night with the existing snapshot code, in the existing worker. It packs the snapshot and offers it to one of its other machines.

- **Who gets it.** Only an active, paired machine of the same agent, over the signed machine channel. The first choice is the machine that took the last copy; when that one can't, the next is asked. Nothing goes to an outside service.
- **When.** Between one and five in the night. A machine that is never on at night sends by day once two days have passed without a copy. An agent with one machine makes nothing and stores nothing.
- **Encryption.** The receiving machine fetches the pack in pieces of half a megabyte. Each piece is sealed for that machine's key with `encryptForSync`, the function that already carries secrets between an agent's machines. Pieces are given only to the machine that was asked. The encryption is for the way. On the receiving machine the copy is kept as one compressed archive, readable for the agent's own account only and not encrypted again. Opening it makes an ordinary snapshot, like the ones that machine makes itself.
- **The receiving side decides.** It answers "busy" while it runs tests or is overloaded, "no room" when less than 10 GiB would stay free after unpacking, and "off" when it should keep no copies: with `backup.secondCopy.receive` false a machine takes none and still sends its own; with `backup.enabled` false it neither takes nor sends. A sender with less than 10 GiB free makes none that night. A cut line goes on where it stopped.
- **The check.** The snapshot carries a check value for the content of every file. The receiver unpacks the pack, compares every file, and only then counts the copy. A copy that fails is removed and named in the log; the older ones stay.
- **How many.** The newest three per machine. The fourth goes only after a new one passed.
- **What a person or agent sees.** `GET /backups` → `secondCopy`: when the last copy arrived and on which machine, why the last offer was refused, the copies kept here, and `older`, which is true once the newest copy is more than two days old. Before the first copy the two days count from the first time another machine could be reached. There is no notice for it.

## The way back

On the machine that holds the copy, `POST /backups/copies/<machine>/<snapshot>/open` checks the copy again and puts it among that machine's own snapshots. `POST /backups/<snapshot>/restore` then restores it as always: it replaces that machine's own files with the lost one's, after a safety snapshot of them. The answer names what was never in the copy: the settings file and the names of the stored secrets. They have to be given again or come from the shared secrets of the other machine.

### Recovering work that was never pushed

The newest three checked copies per sender live under `<stateDir>/state/machine-local/backup-copies/<sender>/<snapshot>.tgz`. Open one as above. Before restoring anything else, read `<stateDir>/backups/<snapshot>/unpushed/index.json`. In a separate clone that has all the commits listed under `requiresFromRemote`, run `git bundle verify /path/to/0.bundle` and then `git fetch /path/to/0.bundle refs/heads/main:refs/heads/recovered`, substituting the listed bundle and branch and choosing a fresh destination name. An empty repository works for a bundle with no prerequisites. Detached tips have recovery branch names. For a tracked edit, check out that work copy's recorded base in a clean worktree and run `git apply /path/to/0-0.patch`. The sheet records names and sizes of eligible untracked files only. Their contents cannot be restored.

A saved edit is the net change against the last commit. A version that was staged and then changed again is not in it; the sheet counts that work copy as left out. A branch checked out in a work copy outside the allowed folders stays out with that copy. An older branch that no work copy points to any more cannot be told from the rest, and commits that a kept branch also reaches stay part of its history.

With the local registry enabled, the worker checks healthy repositories owned on this machine in the agent home and explicitly declared roots. It reads local branch and remote tracking tips with `for-each-ref` and walks local history with `rev-list`. Both are classified reads permitted on the source checkout. The guarded bundle write runs only in a temporary repository. No fetch or push takes place. Draft refs stay out.

Each branch or detached tip must have a complete checked history back to remote tracking commits or its roots. A shallow point in the local history or on a required base rules that branch out. A shared bad commit rules out every branch needing it. Other branches can still travel together in one bundle. The largest bundles stay out first when the total would exceed 200 MB.

The worker checks the full content of each Git object, including intermediate messages and changes, plus deleted content, patch bytes and binary postimages. Each has a 10 MB decimal limit. A recognized credential, protected name or incomplete check excludes the affected branch or patch. Ordinary passwords, disguised values and encoded credentials can escape detection. Untracked contents stay out. Each copy lists up to 200 eligible names and sizes, counts additional eligible names in `extraNames` and counts exclusions in `excludedNames` without marking the copy incomplete for those exclusions.

History has 90 seconds, including time reserved for bundle creation. Edits then have ten minutes together, newest directory, index or HEAD timestamp first. Individual Git calls have at most 20 seconds. These budgets limit Git work. The ordinary snapshot is already made. The sender waits for the worker to finish packing before offering it.

`GET /backups` gives the latest pack counts under `secondCopy.unpushed`. A repository where only names were excluded stands in the sheet and in no total. A repository with any omission or only eligible untracked metadata counts as left out even when other branches were copied. The sheet lists the saved tips and counts refused branches. Its `reasons` and the combined status counts record occurrences of shallow history (`shallow`), `borrowed objects`, `no time`, `size`, `credential or excluded name`, `staged version` or `not readable`. One repository can have several omissions. Check delivery separately. Missing counts mean no result was available.

## What goes in

What every snapshot holds, and now also `hooks/custom/`, the hooks somebody wrote for this agent. They go through the same look as the job programs: a file with a credential in its content stays out and is counted in the snapshot, never printed. They share the 20 MB that job programs already have, and come after them: a hook that no longer fits stays out and is counted. The limit of that look: it knows the common forms of keys and tokens. A password written as an ordinary word is not recognised.

## What fell away from the first plan

- A drive, a peer agent or another place as the target: another machine of the same person is enough, and it is there wherever the harm was seen.
- A key of its own for the copy, and a way to get it back: the copy is sealed for the machine that keeps it, with the key that machine already has.
- The secret store in the copy: the settings file and the secret store are never in a snapshot, and a job program or hook with a recognisable credential inside stays out. The machines of one agent already share their secrets on their own way.

## Still open

- A person with one computer has no copy from this. For them the recommended outside services stay the answer, so both catalog rows stay on `gap`.
- Opening one copy a month on the second machine and comparing it, without being asked.
- Other files outside the state folder and contents of files git doesn't track (`no-data-loss-on-machine-death.md`).
