# A program count that forgot itself is gone, and a code check writes its last line

**Change class:** capability — ladder: not applicable: one member only takes a count away, the other corrects how a code check ends, and nothing acts by itself

These two small changes share no file and are tested together.

The server could count selected programs, but forgot the counts at every restart, and its alarm reached nobody. That count is gone. Processor and memory readings stay. If a tool of your own asked for the count, take that request out.

One of the code checks ended before all its text was written, so a test failed although the code was fine. It now ends when everything is written.

To undo both, revert the change.

## The temporary process count has been removed

The server could count selected programs on its own machine. It kept the most recent counts in memory. That was useful for looking at a short period, but the list disappeared each time the server restarted. A count on Monday could tell you very little about a change since Friday.

The optional warning for a high count also had no way to reach anyone. The server was doing the counting without being able to give that warning or show a trend across restarts.

This update removes the counter and its settings. If you had a tool asking for the count, that request no longer works. Development agents had the counter on by default. Other agents only had it if someone turned it on.

The dashboard still shows how much processor time and memory your agent uses. The rules that decide whether to start more work or clean up an idle session have not changed. The update does not stop any of your other programs.

To undo the change, revert it.

## A check writes its last line before it ends

Before a change is accepted, many small checks look through the code. One of them looks for a certain mistake with default settings. If it cannot read any file at all, it must not say "clean". Instead it names every file it could not read, and in its last line it says that it could not inspect anything.

That is a lot of text, several thousand lines. The check handed the text over and then ended at once. When the program on the other side read slowly, part of the text was still on its way and was thrown away, including the last line. On 27 December 2026 a test on GitHub failed for exactly this reason, although nothing was wrong with the code. The repeat passed.

Now the check only notes how it ended and stops by itself when everything is written. Tried with a reader that starts two seconds late: before, 437 of 3,493 lines arrived; now all of them do. The answer of the check, clean or not clean, is the same as before.

No user of an agent notices anything. Whoever takes this change back gets the rare false alarm again.
