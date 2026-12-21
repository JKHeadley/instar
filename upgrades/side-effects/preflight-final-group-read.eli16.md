# Checking for Leftover Test Workers

**Change class:** correction — corrects: observed: the final cleanup check treats an unreadable process list as a surviving worker — surface: isolated verification can read the list once more within five seconds and still requires confirmed absence

After a test command finishes, the verifier checks for leftover workers. A failed attempt to read the process list can look like a worker that is still running. The verifier now tries once more if the final list is unreadable and time remains in the same five seconds. It proceeds only when a fresh list confirms that the group is empty.

If the list shows a worker, the check fails immediately. An incomplete answer or a late answer cannot clear the check. The verifier reports when it could not tell whether a worker remained. It never repeats the command or skips a test to recover from a failed read.

A recent test command finished successfully, but its cleanup check failed. The old report could not tell us which of these problems had occurred. The new message helps the next person investigating a failure decide whether to look for a leftover worker or a problem reading the list.
