# The provider-wiring test no longer fails just because the machine is busy

The provider-substrate wiring test checks that the server registers both Anthropic adapters, that registration starts no processes, and that a provider built in "force" mode really answers through the subscription pool. That last case calls the provider once. The call is served by a fake pool, but it still travels through the same code path every real AI call takes, and that path includes a host-wide limit on how many AI command-line processes may run at once. The limit keeps a shared file in the user's home folder listing who holds each slot.

On a test machine that also runs a live agent, that shared file is full of the live agent's own helpers. When they hold every slot, the test waits five seconds, gives up with "LLM spawn capacity unavailable (acquire-timeout)", and fails, whatever the change under test contains. The Studio's run journal shows it from 24 to 29 November (UTC), seven times in the last three days; on 26 November it also turned the main branch red. The Codex account-room test and the Gemini alive test had the same problem and were fixed by giving each test a slot file of its own (#4064 and the Gemini follow-up).

This change does the same for the provider-wiring test. Before the "force mode" case builds its provider, it points the host-wide limit at a fresh, empty slot file in a temporary folder, resets the two process-wide gatekeepers that wrap every AI call, and checks that the new file is the one in use. Afterwards it puts everything back and deletes the folder. The limit itself still runs exactly as in production; only the shared file is swapped for a private one. No assertion is weakened, and nothing outside this one test file changes.

The host-wide spawn cap change now in the line (#4125) does not make this unnecessary: it raises the number each process enforces to the machine's shared maximum, but a test that counts the live agent's helpers can still find every slot taken on a busy machine. Isolation is the right fix for a test; the shared number is the right fix for the agents.

Undoing it is a plain revert.
