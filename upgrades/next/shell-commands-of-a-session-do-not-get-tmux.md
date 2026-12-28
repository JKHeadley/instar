# Shell commands of a session do not get TMUX

## What Changed

Shell commands inside agent sessions (Claude and Codex) no longer inherit TMUX and TMUX_PANE, so a script that names its own tmux folder can no longer reach the machine's running sessions by mistake.

## What to Tell Your User

A trial your agent runs with its own private windows can no longer close your open conversations by mistake. There is nothing to set.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Fresh sessions, listing only. Claude: with a private folder named, a shell command listed the machine's real sessions before the change and none after it; the hooks still saw the variable. Codex: both variables arrived empty, a list of hidden variables set beside it stayed in force, and the other variables stayed visible.
