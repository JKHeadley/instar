<!-- bump: patch -->
## What Changed

When the Local Verify status line cannot read GitHub's settings for the main branch, it holds the local floor as settings-unreadable. That hold is safe, but it never said why: the three settings reads (branch rules, branch protection and the ruleset bypass) each threw their error away. The floor gate now keeps the reason for each failed read. The floor-settings log row carries readErrors (which read failed and a one-line reason), the gate's status carries the same, and the local-floor-held row and its signal carry a plain why line, for example: GitHub settings read failed (ruleset bypass: net/http: TLS handshake timeout). A later clean read clears the reasons. Nothing about when the floor holds or releases changes.

## What to Tell Your User

When the test line briefly holds because it could not read GitHub's branch settings, its record now says which setting could not be read and why, usually a short GitHub network failure. Nothing else about the test line changes.

## Summary of New Capabilities

A settings-unreadable hold on the local floor names which GitHub settings read failed and the reason, in the log row, the gate status and the hold signal.

## Evidence

The Studio held the local floor as settings-unreadable from 09:02:06 to 09:03:33 PT on 11 Dec. In that minute all three settings reads failed, and status posts to GitHub failed at the same time with TLS handshake timeouts and unexpected EOF, so the cause was GitHub network trouble, not a local file. The log has 19 such episodes since 7 Dec (4 on 11 Dec), and none recorded a reason. New unit tests cover all three reads failing, one read failing, a clean read clearing the reasons, the one-line reason text, and the hold row carrying the why line only when a read raised an error.
