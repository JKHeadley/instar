# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The dead job pane sweep in `src/core/SessionManager.ts` (`sweepDeadJobPanes`) now asks tmux for `#{pane_dead} #{session_name}` instead of a tab-separated format. Without a UTF-8 locale, tmux prints a control character in `-F` output as `_` (seen on 3.6a and 3.8), so on an agent server started without a locale, as launchd and other background starts often are, the old line never split, the sweep never saw a dead pane, and leftover job sessions were never removed. The sweep's filters are unchanged. Spec: `docs/specs/tmux-sweep-no-tab-separator.eli16.md`.

## What to Tell Your User

Nothing to do. On some setups, finished job sessions that ended with an error were never cleaned up and slowly piled up in the background. They are now removed as intended.

## Summary of New Capabilities

None. An existing cleanup now works with or without a UTF-8 locale.

## Evidence

`tests/unit/dead-job-pane-cleanup.test.ts` failed 6 of 24 in the locale-less screens on main (Mac Mini, M5) and passes 24 of 24 with this change. The new `tests/unit/tmux-format-no-control-chars.test.ts` refuses any tmux format string in src that uses a tab or other control character, and proves it flags the original line.
