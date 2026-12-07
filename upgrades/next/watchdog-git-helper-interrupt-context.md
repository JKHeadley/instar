<!-- bump: patch -->

## What Changed

When the session watchdog interrupts Git's network helper (`git-remote-https`), its record now says what it knew at that moment: whether the helper belonged to a `git push`, whether that push's pre-push hook was still running, the hook's last CPU reading (working, idle, just started, or unreadable), and how long ago a hook was last seen beside the helper. Before this, the record held only the helper's age, so an interrupted push could not be sorted afterwards into "the hook was waiting", "the hook had just finished" or "this was a plain fetch with no hook". This is recording only. What the watchdog spares or interrupts is unchanged. A small per-helper note is kept between polls and dropped when the helper process ends.

## What to Tell Your User

Nothing changes in how sessions behave. If a push is ever cut off by the watchdog again, the record now explains which situation it was, so the cause can be fixed instead of guessed.

## Summary of New Capabilities

Watchdog intervention records for Git's HTTPS helper carry a `gitTransport` block: `underPush`, `prePushHook` (present or absent), `lastHookCpu`, and `msSinceHookSeen`.

## Evidence

From 24 Nov to 5 Dec the watchdog interrupted Git's helper 12 times on one agent (21 log rows; most interruptions are written twice). Two came after the 24 Nov fix (#3776) was installed (4 Dec at 449 s on a push, 5 Dec at 238 s on a fetch), and neither record could show which gap, if any, caused it. Integration tests cover a helper beside an idle hook, a helper just after its hook finished, a helper under a plain fetch, a non-Git stuck command (no block), and the per-helper note being dropped when the helper exits. The existing push-wait verdict tests are unchanged.
