# The progress check finds a project that was confirmed on another machine

## What Changed

A project that was confirmed on another machine is judged like any other: its progress is seen, and it is woken when it stands still.

## What to Tell Your User

If your agent runs on more than one machine, it now also notices when a project stands still that you confirmed on a different machine than the one working on it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

One more complete reading of the project records for each check and each wake-up of an enrolled project. The pause between two restarts already made the same reading. Six cases in two existing files fail without the change. Two machines have records there: the confirmation stands only on the other one. The check finds the project, takes the attempts and the progress only from the machine that owns it, and allows the next restart after one hour instead of a whole day. The daily check judges the project; without the change it leaves it out. When the project is edited on the other machine, the edited one counts. When one machine cannot be read, the answer is that it could not check, even if a confirmation stands here. Two cases run the real sending of a wake-up: it goes out for a project confirmed on the other machine, and its record names that confirmation; while one machine cannot be read, nothing is sent. The invented world of the sending test now says that the owner has not paused the project, as the real server does; before, three older cases there were refused for that reason alone and now test what they name. The older test of the turn-end capture got the joined reading in its invented journal, as the real server has it.
