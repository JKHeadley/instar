# Explain why automatic repairs paused

## What Changed

Change the title and body of the existing notice to explain what counts toward the limit. Keep the threshold, retries, routing, priority and ownership rules unchanged.

## What to Tell Your User

The revised notice says that automatic repairs paused and explains why one incident can count several times. It keeps the conversation reference and tells the reader where to find the detailed log. The same system still decides when to pause. The wording cannot tell us why the second machine missed the deadline or whether a second copy is still running. The agent can check its own log to distinguish missed confirmations from separate incidents. Automatic repair resumes when enough events age out of the counting window.

## Summary of New Capabilities

This corrects the wording of an existing notice.

## Evidence

On December 23 UTC one duplicate and two late confirmations triggered a notice claiming three duplicates. The regression drives one duplicate through two confirmation timeouts and checks the single incident, pause and notice. The existing repeated detection case checks the same threshold.
