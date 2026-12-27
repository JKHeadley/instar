# An answer written while the server is down is no longer lost

## What Changed

An answer written while the server is down goes out by itself when the server is back.

## What to Tell Your User

If your agent answered in the moment its server restarted, the answer could be lost without a word. Now it goes out by itself, once, when the server is back. You need to do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

With the real script, the real curl and a real small server: refused = queued with zero attempts; broken after the start = unknown and not queued; a server error = queued with one attempt, as before. Through the production start the queued answer is sent once in two passes. The real script meets a closed port and puts the answer into the queue; the production start sends it once. A connection that breaks later stays unknown and is not sent again. Installed scripts are replaced by the update, and a script with own changes stays.
