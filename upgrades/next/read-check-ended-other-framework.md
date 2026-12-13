# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The delivered-means-read check no longer bounces messages when a Codex (or any non-Claude) recipient session restarts. The check can read only Claude Code transcripts, so while a Codex session runs it answers "cannot tell" and its messages stay delivered. When that session ended, the check used to answer "not read" for every message it had ever held: each one was resent once, failed as resolved-session-ended, and its sender got a not-delivered notice, even for messages answered hours earlier. An ended session of another framework now answers "cannot tell", as it did while it ran, so nothing is resent and no notice goes out. An ended Claude session is unchanged: its transcript still decides read or not read.

## What to Tell Your User

When one of my sessions restarts, other sessions no longer get a flood of false "not delivered" notices for messages it already answered.

## Summary of New Capabilities

None; a correction to the read check.

## Evidence

On 12 Dec 2026 at 18:17-18:20 PT two Codex sessions were restarted onto a new model. The server then sent 31 false notices to one sender and 76 to another, for messages back to 10:42 that the recipients had answered. One traced example sat delivered from 16:18 to 18:17, was moved to queued as not read 5 minutes after delivery, and failed as resolved-session-ended at 18:18; the ended session record showed framework codex-cli.
