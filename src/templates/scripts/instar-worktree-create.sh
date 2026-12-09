#!/usr/bin/env bash
# instar-worktree-create — wrapper that delegates to `instar worktree create`
# when available, with an inline fallback for hosts that don't have the CLI
# on PATH yet.
#
# Background: Claude Code's sandbox scopes filesystem access to the agent's
# primary working directory. Worktrees outside that directory are subject
# to mid-session EPERM revocation. The `instar worktree create` subcommand
# (Layer 1 of the agent worktree convention, src/core/InstarWorktreeManager.ts)
# places the worktree in the sandbox-safe area and refuses any other
# destination. This wrapper guarantees agents always reach that path
# regardless of how `instar` is installed on the host.
#
# Spec: docs/specs/AGENT-WORKTREE-CONVENTION-SPEC.md §Sequencing.
#
# Usage:
#   instar-worktree-create.sh <branch>
#   instar-worktree-create.sh <branch> <slug>

set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Layer 1's resolveAgentHome() prefers INSTAR_AGENT_HOME; this wrapper sets
# it from the script's own location so resolution is deterministic regardless
# of CWD or how the user invoked us.
export INSTAR_AGENT_HOME="$(dirname "$SCRIPT_DIR")"

# Honor explicit override first.
if [[ -n "${INSTAR_BIN:-}" && -x "$INSTAR_BIN" ]]; then
  exec "$INSTAR_BIN" worktree create "$@"
fi

# Resolve to an absolute path — shell aliases (like `instar` → `npx instar`)
# are not honored by `exec`, so we must verify a real binary path.
INSTAR_RESOLVED="$(command -v instar 2>/dev/null || true)"
if [[ -n "$INSTAR_RESOLVED" && "$INSTAR_RESOLVED" == /* ]]; then
  exec "$INSTAR_RESOLVED" worktree create "$@"
fi

# Fall back to npx when instar is not on PATH as a binary. Most installs
# reach the CLI via `npx instar` rather than a globally-linked binary.
if command -v npx >/dev/null 2>&1; then
  exec npx --no-install instar worktree create "$@"
fi

# No CLI reachable. The old inline fallback here did a raw `git worktree add`
# and linked node_modules, which made a folder with no hooks and no Node pin:
# commits from it skipped every local check without saying so. Stop instead.
echo "error: the instar command is not reachable (not on PATH, and npx is missing)." >&2
echo "A worktree made without it would run no commit or push checks, so none was made." >&2
echo "Put instar on PATH or set INSTAR_BIN, then run this again." >&2
exit 1
