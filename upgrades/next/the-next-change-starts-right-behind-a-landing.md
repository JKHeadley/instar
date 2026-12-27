# The next change starts right behind a landing, and the release calculation is already done

## What Changed

After a landing the next change starts at once, also when the load report of the testing machine still shows the run that just ended. The calculation for a release that landed during a run is made while the run is still going.

## What to Tell Your User

Nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The new checks run the real service with made-up machines and a made-up clock. The next change is sent in the same pass as the landing, although the load report still shows the run that ended. It is not sent when the machine is impaired, when its server is slow, when memory is short, or when the signals cannot be read; each of these leaves one line in the log. After 89 seconds the reading still counts as our own run, after 90 it does not. The calculation is asked for once, while the change tests; a hand-off that comes sooner waits for it, and a failed one is made again. An older check stays as it was on purpose: there a machine reads as overloaded without a run of ours that just ended, and it is still passed over. Only a good early answer is used, and only for the same three commits; with more than one release the calculation is made at the end, as before.
