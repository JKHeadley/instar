<!-- bump: patch -->
## What Changed
Session launches no longer put credentials or task prompts on a tmux client's command line. Before, the four SessionManager launch paths (headless, rerouted, interactive, triage), the interactive pool and the Anthropic and Codex headless transports passed values such as INSTAR_AUTH_TOKEN, CLAUDE_CODE_OAUTH_TOKEN, ANTHROPIC_API_KEY or the whole task prompt as `tmux new-session` arguments, so each value sat in the tmux client's argv, readable by any process permitted to inspect that client's arguments for as long as the client ran. These launches now write the whole new-session command to a private 0600 file in a 0700 directory owned by the user and run `tmux start-server ; source-file <file>`, so the client's argv holds only the file path. The session receives exactly the same environment as before. Cleanup attempts removal when the client returns or a write fails, and later launches attempt to remove such files at least a minute old. A write of the private file that makes no progress now fails immediately instead of looping. If the private file cannot be prepared safely, the launch fails through each caller's existing spawn-failure message.

## What to Tell Your User
You can start sessions as usual. The seven updated launch paths keep sign-in tokens and task text out of the tmux client's command-line arguments.

## Summary of New Capabilities
Session launches pass credentials and task prompts to tmux through a private file instead of command-line arguments.

## Evidence
Unit tests for the private launch file (directory ownership and mode checks, exclusive 0600 create, removal on success, error and timeout, the stale-file sweep, and a write that stalls after 7 bytes refusing at once with no file left), for the bounded new-session path, and for the three outside callers; an integration test of topic framework dispatch. Safe Build Updates and Jobs and Projects reviewed both members independently of their authors. Identity reviewed the first member's rebase resolution and zero-progress fix. Machine Stewardship reviewed the composition.
