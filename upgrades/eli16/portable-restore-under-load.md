# A failed job transfer no longer leaves a person's file changed (ELI16)

## What this is about

One machine can send a person's scheduled job, with the files it needs, to another of their machines. When the person approves it, the receiving machine writes each file and then records that the job is installed. If anything fails part way, it is supposed to put every file back the way it was and leave no trace.

Every file write goes through a small helper program, and each run of it is given 3 seconds. On a busy machine that is sometimes not enough, and the helper is stopped.

## What went wrong

Two things, both read from the code. A test failure that matches them happened twice on the M5 (5 Dec and 13 Dec), in full test runs, and passed when run alone.

1. If the helper is stopped while putting a file back, the file is not retried. It stays changed. The job is held back and a warning is logged, so this one is at least not silent.
2. The worse one: if the helper is stopped right after it wrote the new file but before it answered, the transfer code thinks nothing was written. It never puts that file back, reports the rollback as complete, and clears its records. The person's file is left changed and nothing says so. A run with the helper stopped at exactly that point shows it on today's main.

## What changes

1. Before writing each file, the transfer reads what is there now, so it can always be put back.
2. A write that failed is treated as "maybe written". On rollback, that file is put back only if it now holds the new bytes. If it holds anything else, it was not changed by this transfer and is left alone.
3. Putting a file back is tried up to three times, for at most about 10 seconds in total, checking each time that the file still holds exactly what this transfer wrote. Each try keeps the 3 second limit. A longer limit would freeze the whole agent server while it waits, because the call blocks it.
4. If every try fails, the job stays held back with a warning naming the file, as before. It is never reported as complete.

## What a person sees

Nothing in the normal case. When a transfer fails, their files are as they were before it, or the job stays held back with a reason. A changed file is never left behind silently.

## If it is wrong

Reverting this one change restores the old behaviour exactly. There is no stored data, setting or migration to undo.
