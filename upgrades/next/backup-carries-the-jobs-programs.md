# A backup now holds the programs the scheduled jobs run

## What Changed

A backup also saves the job definitions and the programs in the scripts folder of the agent. After a restore the next start brings the built-in ones up to date.

## What to Tell Your User

Nothing. The next backup holds the two folders.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new checks run the real backup on made-up homes: a snapshot is restored into an empty home and every job finds its program there, still executable. Files with a made-up key inside, key files, copies, links and large files stay out and are counted. A snapshot made before this change still restores. Four of the five checks fail without the change; the fifth guards the old snapshots and passes on both. One older test about a file that disappears during a snapshot removed it too early for the new order; it now does so at that very file. Existing agents need no step: the backup adds its own list to a list somebody saved, and never replaces one. The snapshot record has a new field with three numbers: files saved, files left out by reason, and active jobs whose program is not in the snapshot. Old snapshots have no such field and stay valid.
