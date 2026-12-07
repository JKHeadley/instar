<!-- bump: patch -->
## What Changed
Unix sockets (the server's wake socket for the listener daemon and the Telegram origin notice socket) now always get an address short enough for the operating system. When `<state dir>/<name>` would exceed the limit (103 bytes on macOS, 107 on Linux), the socket goes in a private per-user folder, `/tmp/instar-<uid>`, under a name derived from the full path, so the server and its clients still find each other. Before, an agent installed in a deep folder could not open these sockets at all (`listen EINVAL`).

## What to Tell Your User
Nothing changes for most installs. If an agent lives in a very deeply nested folder, two background connections that used to fail silently on macOS now work.

## Summary of New Capabilities
No new capability. Existing sockets work from deep install folders.

## Evidence
5 Dec 2026: the #4305 E2E lane failed on a 113-byte socket path. New unit tests cover the fit boundary, byte counting, the Linux limit, symlinked spellings, the folder safety checks and a real listen at a moved path.
