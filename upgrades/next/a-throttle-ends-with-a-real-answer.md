# A throttle ends when the model answers

## What Changed

After a server-side throttle or API error the server now sees when a Claude session is working again, and stops nudging it. Before, it could miss the recovery, report that it cannot get through, and restart the session on another login.

## What to Tell Your User

When the service was busy for a moment and I am working again, I no longer tell you that I cannot get through, and I am not restarted for it.

## Summary of New Capabilities

None. An existing check works where it did not.

## Evidence

Tests hold both sides: a real answer after the throttle ends it, while the nudge of the server itself, a further error line and the file of another session do not. A session that answers during a pause gets no further nudge.
