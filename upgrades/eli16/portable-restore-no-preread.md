# A failed job transfer never quietly leaves a file changed, at no extra cost (ELI16)

## What this is about

One of a person's machines can send a scheduled job, with the files it needs, to another of their machines. When the person approves it, the receiving machine writes each file through a small helper program, then records that the job is installed. Each run of the helper gets 3 seconds. If anything fails part way, the machine is supposed to put the files back and leave no trace.

## What went wrong

On a busy machine the helper can be stopped right after it wrote a file but before it answered. The transfer code then thought nothing was written, reported the rollback as complete, and left the person's file changed with nothing said. Also, a file that failed to be put back was not tried again.

An earlier version of this fix read every file before writing it, so it could always put it back. That doubled the helper runs on every transfer. On a loaded machine each extra run is one more chance to be stopped, and it made a test fail on the M5 on 13 Dec. So that version was pulled.

## What changes

1. A normal transfer runs the helper exactly as often as before: once per file.
2. If a write fails, the file is checked once. If it now holds the new content, the machine cannot know what was there before, so it leaves the file as it is. It does not claim the rollback worked: the job stays held back and is listed as interrupted, with a warning naming the file.
3. Files the helper did report changing are put back, with up to three tries in about 10 seconds, each checking the file still holds exactly what this transfer wrote.

## What a person sees

Nothing in the normal case. When a transfer fails, their files are as before, or the job is held back with a reason they or their agent can see. In a rare case, one file may hold the new content while the job is held back. It is never left changed without a word.

## If it is wrong

Reverting this one change restores the old behaviour exactly. Nothing stored changes format.
