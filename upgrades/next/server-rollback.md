# Going back to the previous version also works with the server stopped

## What Changed

Until now only a running server could go back to the version it ran before. When a new version did not come up at all, nothing could. The command `instar server rollback` now does that with the server stopped: it runs the same checks as the running server's rollback, uses only the copy kept on the machine, and refuses with the reason when something does not fit. It does not stop or start the server.

A running server also asks a few guards that need its own data. They have nothing to say about versions from 1.3.2216 on, so the command refuses anything older instead of asking them.

## What to Tell Your User

If a new version of me does not start, the version before can be put back on the same machine without a download, as long as both handle messages in progress the same way.

## Summary of New Capabilities

- `instar server rollback`: with the server stopped, put back the version kept beside the install.

## Evidence

Tested in throwaway folders: going back with and without live delivery records; refusals while something listens on the port, for unreadable settings, for a copy that is too old, for a command of another version, for a copy that fails its check, and for differing delivery code. The real guards were asked at their limit and just below it. No real machine has used the command yet.
