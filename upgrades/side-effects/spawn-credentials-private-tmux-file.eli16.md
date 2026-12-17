# Secrets no longer show up in the list of running programs when a session starts (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 the four SessionManager launch paths (headless, rerouted, interactive, triage) at main cdc9d4bd passed INSTAR_AUTH_TOKEN, a memory-session token, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY and other secrets as tmux new-session -e arguments, so each value sat in the tmux client's argv, readable by any process on the machine for as long as the client ran — surface: src/core/SessionManager.ts runBoundedNewSession, the one function every SessionManager new-session goes through

When the agent starts a working session, it hands the session some secrets, such as its own access key and the sign-in token. It used to write them into the start command itself, and any program on the computer can read a running command. Now the start command is written into a small private file that only this user can open, tmux reads it from there, and the file is deleted at once. The session still gets exactly the same secrets; they just never appear in a command anyone can see.

## Seen before

- **Searched:** earlier fixes to how sessions start and how secrets are passed to helpers.
- **Found:** (searched 2026-12-15) a fix that made the tmux server start cleanly, which left this one short-lived command as a known gap.
- **Differs:** this closes that gap without changing what the session receives.
