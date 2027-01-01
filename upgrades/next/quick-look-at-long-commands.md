# A quick model looks first whether a long-running command is fine

## What Changed

On development agents a small, quick model now looks first whether a long-running command is still doing its work. The large model is asked only when that is not sure, and it alone may call a command stuck.

## What to Tell Your User

A development agent now spends less of its allowance on checking commands that are simply still running. Ordinary agents do not have this yet, so nothing changes for you now.

## Summary of New Capabilities

On development agents a small, quick model looks first whether a long-running command is still doing its work. `monitoring.watchdog.jevFirst: false` turns it off without a restart. `GET /jev-first/summary` shows the point `watchdog-legitimate`.

## Evidence

To be looked at after the installation: seven days later the session that proposed the change, which does not write its code, counts how often the quick look was enough, and how often the large model disagreed in the one in twenty. Any wrong “it is fine” on a command that really hung is named. The entry in the list of feature steps then keeps counting: wider use needs seven days, at least a hundred answers and none that was graded wrong, and a change of the code. GET /jev-first/summary shows the figures of the point watchdog-legitimate. The cases run the real guard with invented commands, an invented clock and an invented answer of the quick model: both limits met exactly and each one missed by a hundredth; a second figure that is missing, empty, a word, negative or above one; a “stuck”, a “cannot tell”, a contradictory answer, an error, a timeout and another version; a command that reaches the time limit and is interrupted only after two answers of the large model; and the one in twenty with both answers on record. One case goes through the real address of a server: an ordinary agent never asks the quick model, and the switch counts without a restart. Before the change was built, the same questions were tried once on fresh records, with the limits fixed in advance; that trial is not part of the cases.
