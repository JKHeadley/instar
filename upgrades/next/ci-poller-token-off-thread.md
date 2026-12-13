<!-- bump: patch -->

## What Changed

The CI failure poller now reads the agent's GitHub token off the server's main thread. Before each poll it read the token from the agent vault synchronously, and on macOS that read runs the keychain tool and waits for it, which froze the server for 1.1 to 1.6 seconds six times since 9 Dec. The read now runs in a short child process with a 20 second limit; `GITHUB_TOKEN` is still used first when it is set. A missing or failed token read skips the poll exactly as before, with no GitHub call.

## What to Tell Your User

Your agent should no longer pause for a second or two when it checks CI for failures. You do not need to do anything.
