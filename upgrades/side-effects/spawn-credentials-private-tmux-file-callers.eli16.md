# Three more places stop showing secrets in the list of running programs (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 at main cdc9d4bd, three tmux new-session callers outside SessionManager put secrets in the tmux client's argv: the interactive pool (src/providers/adapters/anthropic-interactive-pool/pool.ts) and the Anthropic headless transport pass CLAUDE_CODE_OAUTH_TOKEN or ANTHROPIC_API_KEY as -e flags, and the Anthropic and Codex headless transports pass the whole task prompt as an argument — surface: the three spawn calls, each a single execFileSync(tmuxPath, ['new-session', ...])

The earlier fix stopped the main session launcher from writing secrets into its start command. Three other launchers did the same thing: the pool of ready Claude windows, and the two background runners for Claude and Codex. They now use the same private file, so the sign-in token and the task text never appear in a command that other programs on the computer can read. The sessions still receive exactly the same values.

## Seen before

- **Searched:** the earlier launcher fix and the other places that start tmux.
- **Found:** (searched 2026-12-15) the earlier fix named these three as the next step; the Antigravity sign-in windows pass no secrets, so they stay as they are.
- **Differs:** same method, three more launchers.
