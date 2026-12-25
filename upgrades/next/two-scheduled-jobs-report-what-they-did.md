# Two scheduled jobs report what they really did

## What Changed

The memory export job said there was nothing to export although it had written entries, and the project map job said "done" even after a failure. Both now print the real numbers, and end as failed when the server refuses.

## What to Tell Your User

Nothing to do. If you ask your agent what these two jobs did, the answer is now right.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One report of 23 December 2026: 239 of 239 runs with the wrong sentence, 34 entries written. The tests run the real scripts in the shell with answers that contain line breaks and quotes, with an empty export, with a failed one and with a refusal. The updater test shows that only an unchanged old script is replaced, once, and that times and switches stay. The stand-in for the server refuses every call without the right key, and one case per job has only a placeholder in the settings.
