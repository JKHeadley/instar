Instar now supports Antigravity, Google's coding tool, as one of the AI programs it can run. To check that nothing was missed, we went through every place in Instar that mentions Codex by name but never mentions Antigravity, and found five that only understood Claude Code or Codex.

First, the part that sends you "still working" messages decides that a session has finished by looking for Claude's prompt on screen. Antigravity's screen looks different, so on an Antigravity agent those messages never stopped. Antigravity now tells it what its own idle screen looks like.

Second, when the agent's server keeps failing, a helper starts a Claude session to diagnose it. On an agent set up only with Antigravity, that tried to use Claude anyway. It now stays off for agents that don't use Claude.

Third, when another agent sends a follow-up on a conversation that ran in Antigravity, Instar searched through Claude's, Codex's and Gemini's saved conversations, which can be slow, and then gave up anyway. It now gives up at once.

Fourth, the suggestion to add a second AI assumed the main one was Claude whenever it wasn't Codex. It now gets an Antigravity agent's main AI right.

Fifth, an agent that runs only Antigravity never had its instruction file refreshed before a session, so it could forget how to reply on Telegram. Antigravity now has its instruction file, the same AGENTS.md that Codex, Grok and Pi use.

Claude Code and Codex behave exactly as before.
