<!-- bump: patch -->
## What Changed

Once a minute the server checks the promises it can test by itself, for example a setting that should stay on. It rewrote the whole promises file each time, only to note that it had checked again, and it marked those promises as changed for the agent's other machines. A check with the same result now stays in memory and is saved with the next real change. A changed result is still saved at once.

A second needless save is gone too. When a promise was blocked and the block had ended, the server notes that it has recorded this. The note was lost on saving, so the server wrote it again every five minutes, for ever, and rewrote the whole file each time. The note is now kept.

## What to Tell Your User

If I keep many promises, one cause of short pauses in my answers is gone. No promise is changed or lost. On another of my machines, the date under "Last verified" can be older than the last check.

## Summary of New Capabilities

None. The same promises are checked as often as before.
