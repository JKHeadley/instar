# The stop check asks a model only when somebody could hear the answer

## What Changed

Sessions finish a turn several seconds sooner on ordinary installations: a background check no longer asks a model when nobody would hear its answer. Nothing else changes.

## What to Tell Your User

Nothing. The notice about a background run that stopped too early still comes as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The end of a turn was measured five times with and five times without the question on 26 December 2026, on the installed version 1.3.2683, with a made-up ending, in an empty folder, and with a stand-in model whose answering times follow real calls: 5.3, 5.8, 7.7, 9.8 and 11.9 seconds against 0.1 to 0.3 seconds. The full green run was made on head ab729e56. The sealed change agrees with that head in every file under src. Since then the two texts of the spec changed and one expected value in an existing test, which names the new count. The cases call the real route. Without a listener there is no model call, no row, and the turn ends at once: no background run, a run that is over, no Telegram, the notice switched off, and also when the faster first model is set up. The model is still asked for a live run, for a live run with attended sessions included, when the run file is there but cannot be read, when the notice cannot answer, with the observing guard on, when the state of that guard is unclear, and in the blocking mode, whose limit on reminders still works. Asking the notice whether somebody could hear sends nothing, logs nothing and uses up nothing: the real stop afterwards is told exactly once.
