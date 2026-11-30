# Drift profiler — plain-English overview

## What this is about

Echo's server on three of our Macs keeps freezing. For anything from 8 seconds to over a minute it stops answering, then carries on. While frozen it isn't busy computing: it is waiting, stuck inside some routine check that starts a small program or touches files, and waits for it before doing anything else. We can see that it froze, and roughly what kind of thing it was doing, but not which part of Echo's own code did it. Without that name, every fix is a guess. Today we tested and ruled out five guesses in a row.

## Why not just use a profiler

The usual tool, the CPU profiler built into Node, works by interrupting the program hundreds of times a second with a signal. On these Macs that once crashed the server outright, because of a library Echo loads for memory search. The other usual way, opening a debugging port, would let any other account on the same Mac run code inside Echo while it is open. Neither is acceptable.

## What changes

Echo already has a safer tool for its boot: for two minutes after starting, it times every piece of work the server runs, and writes down any that took more than a second, along with where in the code that work was scheduled. This change reuses that same tool after a freeze. When Echo notices it was frozen for 5 seconds or more, it switches the tool on for one minute, records which pieces of work took over a second and where they came from, then switches it off. Because these freezes come back every few seconds, that minute catches the next ones. The result is one line in a small log file, naming the code to fix.

## Safeguards

It only watches and writes; it never restarts, stops or blocks anything. It runs at most once every ten minutes, for one minute, keeps at most 25 entries per run and the last 200 runs, and each entry holds only names of code, short file paths and line numbers, never message text or values. It is on by default only for development machines, and it can be switched off.

## What a reader needs to decide

Nothing beyond the reviewer's approval that the Chief of Staff asked for. Once it has named the freezing code on a machine, the actual fix (moving that code off the server's main path) follows as its own change.
