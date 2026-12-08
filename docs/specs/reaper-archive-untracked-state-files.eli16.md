# Plain overview: the clean-up job stops keeping old checkouts over leftover tool files

## What this is about

Agents work in separate copies of the code, called checkouts or worktrees. When a piece of work is merged, a background clean-up job, the worktree reaper, deletes the old checkout to give the disk back. It is careful: if a checkout holds anything that might be someone's unsaved work, it keeps the whole checkout forever.

## The problem

On the Studio, the reaper keeps 295 checkouts because they look like they hold unsaved work. In a random sample of 30, 12 were "dirty" only because tools had left files in the agent's state folder, `.instar/`: test-run logs, job reports, verification output, and PR descriptions written to a file before posting. None of that is unsaved code. Each checkout still costs real disk, about a third of a gigabyte for the code and up to almost a gigabyte more when it has its own installed packages. A first estimate said about 50 GiB was held this way; that was wrong. Many of the same checkouts are also kept for other folders that git ignores (test caches, logs, agent state, installed packages), which this change does not touch. The honest figure for this change alone is about 4 to 7 GiB on the Studio. The Chief of Staff chose to land it now and give those other folders their own follow-up change.

## What already exists

The reaper already archives two kinds of leftovers before it deletes a checkout. One is the commit gate's own records. The other, since November 19, is a short list of generated files. It copies them into an archive folder in the agent's home, checks that each copy is byte-for-byte identical, and only then deletes the checkout. A last check just before deletion stops everything if anything changed in the meantime.

## What is new

Untracked files in `.instar/` join that archive path. They are copied, verified and then deleted with the checkout. Nothing is thrown away: every file is in the archive folder, under the checkout's name.

## The safeguards

- Only files git calls *untracked* qualify. A change to a file the project already tracks still counts as real work, as does a deleted file or a staged change.
- A file in a part of `.instar/` that holds real project source still counts as real work. That covers `.instar/hooks/`, `.instar/scripts/` and every other folder with a committed file. A half-written new hook is never archived away.
- Links, and files under a linked folder, count as real work.
- If the job cannot read which folders hold source, nothing qualifies.
- If one checkout's leftovers add up to more than 256 MiB, the checkout is kept, so the archive cannot balloon.
- A new file that appears between the copy and the deletion stops the deletion.
- The other existing checks are unchanged. A checkout must still be merged, idle and not in use by any process.

## What a reader needs to decide

Nothing beyond the archive-not-ignore choice, which the Chief of Staff already has: a straight "ignore" would have lost hand-written files, so this archives them instead. The real reclaim also depends on how many of those checkouts are merged and idle, which the reaper report will show after the first live pass.


## What changed in review

The first review round asked for more safety, and all of it is in:
- archived copies are private to the owner;
- password-like files are never archived (they keep the checkout instead);
- a file changed in the last 30 minutes keeps the checkout;
- an archived copy is never overwritten;
- the checks are repeated right before each file is removed and right before the checkout goes to the trash;
- if the cleanup is killed halfway, the next run puts the files back.
