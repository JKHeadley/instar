# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The stuck-command watchdog now recognises an Antigravity session's process (the cask `antigravity` binary that the agy wrapper execs as the tmux pane root), using the Antigravity framework's registered process pattern and exclusions; a framework opts in with the new `execsAsPaneRoot` field on its process signal, which only Antigravity sets. Before, only `claude` and `codex` were matched there, so Antigravity sessions were skipped and a command stuck inside one was never interrupted. Claude Code and Codex matching is unchanged; Grok is deliberately not widened until its shared leader process is protected.

## What to Tell Your User

If a command gets stuck inside one of my Antigravity sessions, I now notice and stop it the same way I already do for Claude Code and Codex, so that conversation doesn't sit frozen.

## Summary of New Capabilities

Stuck-command recovery covers Antigravity sessions.

## Evidence

tests/unit/SessionWatchdog-pane-root.test.ts: Claude/Codex name forms kept; shells, node and unrelated binaries rejected; the Antigravity cask path and `agy` found and the desktop app excluded; Grok left out; a pattern matches only with `execsAsPaneRoot`; no shipped signal other than Antigravity opts in.
