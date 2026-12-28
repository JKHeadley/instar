# Keep the server running after an SSH handshake times out

## What Changed

The server now handles a second connection error after a timeout without interrupting unrelated work.

## What to Tell Your User

The connection still fails and reports the timeout. You do not need to change your settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Watch for server exits caused by connection loss after a handshake timeout during the first seven days after installation. The target is zero. Against a silent local peer each client reported the original timeout and survived the second error. Each isolated process exited with an uncaught error before the change.
