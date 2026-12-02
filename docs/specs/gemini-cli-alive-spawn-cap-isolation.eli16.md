# The Gemini alive test no longer fails just because the machine is busy

The Gemini "feature is alive" test checks that an agent set up for the Gemini command-line tool can build a working Gemini connection through the same code the server uses, and that a real one-shot call gets through. On the way, that call passes through a host-wide limit on how many AI command-line processes may run at once. The limit keeps a shared file in the user's home folder listing who holds each slot.

On a test machine that also runs a live agent, that shared file is full of the live agent's own sessions. When they hold every slot, the test waits five seconds, gives up with "LLM spawn capacity unavailable (acquire-timeout)", and fails, whatever the change under test contains. On 28 November at 21:57 this failure turned the main branch red and held 33 waiting changes. A Codex test had the same problem earlier that day; PR #4064 fixed it by giving that test a slot file of its own.

This change does the same for the Gemini test. Before it builds its Gemini connection, the real one-shot case points the host-wide limit at a fresh, empty slot file in a temporary folder, resets the two process-wide gatekeepers that wrap every AI call, and checks that the new file is the one in use. Afterwards it puts everything back and deletes the folder. The limit itself still runs exactly as in production; only the shared file is swapped for a private one. No assertion is weakened, and nothing outside this one test file changes.

Undoing it is a plain revert.
