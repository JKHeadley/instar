<!-- bump: patch -->
## What Changed

Three end-to-end cases that wait out the real 65 second lease window stand in one file and wait side by side. Four integration cases about a silent server or a silent computer wait for a shorter time and check that the program asked for its own full limit. The list of fixed waits in tests goes from 331 to 329.

## What to Tell Your User

Nothing. Only tests changed.

## Summary of New Capabilities

None; some tests became quicker.

## Evidence

- The change: 55 of 55 cases pass in 5 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- The change: 50 of 50 cases pass in 4 files, 0 skipped.
- Damaged on purpose (the program ignores its limits towards a silent server or computer): 51 of 55 cases pass, exactly 4 fail.
- Damaged on purpose (nothing renews a held lease any more): 0 of 3 cases pass, exactly 3 fail (our Linux machine, result waittogether3R2).
- Damaged on purpose (only the writer of Telegram messages stops the renewal): 2 of 3 cases pass, exactly 1 fail (our Linux machine, result waittogether3R3).
