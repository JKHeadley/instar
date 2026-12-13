# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The subscription swap gate no longer treats a Claude session as busy just because it keeps background Bash tasks or monitors running while it sits at an idle prompt. Before, every such session (in practice every standing session) was refused as session-busy, so it could never be moved to another account without first stopping its monitors. Only the swap gate changes; every other reader of the session work-state probe is unchanged. A foreground command (as long as Claude Code shows its usual working hint), an unreadable pane, a non-Claude child process and the autonomous-mode stop hook still read busy. A session moved this way is told in its restart prompt that its background tasks and monitors ended, so it can re-arm them.

## What to Tell Your User

Account moves to spread usage now work for sessions that keep background checks running, instead of being refused as busy.

## Summary of New Capabilities

None; a correction to the swap gate.

## Evidence

On 12 Dec 2026 an idle standing session showing one monitor and two background tasks was refused every swap as busy. The probe counted its background Bash shells as an in-flight turn. Claude starts foreground and background Bash the same way, so the fix uses the pane footer the probe already reads: a foreground Bash call always shows the working footer.
