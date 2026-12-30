# New sessions start without paid keys of other providers

## What Changed

Every new session and helper now starts with five paid keys of other providers set empty: the two for Grok, and the ones for Gemini, Google and OpenRouter. The names stand in one list. The server keeps its own environment, and signing in by account works as before.

## What to Tell Your User

New sessions of mine no longer receive paid keys for Gemini, Google or OpenRouter that happen to stand in the server's environment, so none of them can cause a bill by accident. If you use Pi with such a key, tell me, and I will put the key into Pi's own settings; a Pi conversation that only inherited it can no longer use it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Before the change a helper started by a real, private tmux server that held five invented keys received all five; after it, none. New cases check every start path with invented values, that the server keeps its own keys, and that a real tmux server which already holds the keys does not hand them on. Without the repair 17 of the 18 planned cases fail on what they expect; the last one compares Gemini's list with the new list and cannot run without the change, so it is no proof. Two test files that name a changed file run only with a real, signed-in program and were not run: gemini-setup-narrative-lifecycle and job-tool-confinement-live.
