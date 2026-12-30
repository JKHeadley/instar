# Check a quiet command twice before stopping it

A script can look quiet while it waits for a test result or a turn on a busy computer. The watchdog used to be able to interrupt it after a single reading. That could waste work even when the script was just minutes from finishing.

Now the watchdog remembers which process it saw and when that process started. It leaves the script running and keeps checking other commands. If the script finishes, the watchdog forgets the first reading. A new script that gets the same process number starts with a clean record.

If the same command still looks stalled ten minutes later, the watchdog reads the terminal again. If the model now sees a good reason for the wait, the command can keep going. If it still looks stuck, the usual safety checks apply before an interruption.

A real stall can last at least ten minutes longer. Two wrong readings can still stop useful work. The existing time limit still applies when the model cannot give an answer. The protections for pipelines, active work and declared long runs stay in place.

To undo the change, revert it.
