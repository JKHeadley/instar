# Advance the test clock during two updater restarts

The updater records which version was installed, then pauses for two seconds before a silent restart. Two tests waited for that pause in real time because their simulated clock followed the wall clock.

Start each manual update and advance the existing clock by two seconds. Wait for both operations together so an update error still fails the test.

Both tests read the saved version after the update finishes. The three checks that start the updater on a schedule keep their original timing.

If a later change adds real work before the pause, the simulated clock could advance too early. The automatic clock still runs, so the symptom would be a slower test. Check the measured time for the whole file.
