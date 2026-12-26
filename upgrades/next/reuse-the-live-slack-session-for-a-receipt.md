# A private submission reaches the Slack conversation already handling it

## What Changed

An authorized receipt can now reach the live Slack session that requested the information. The server checks the exact channel or thread first.

## What to Tell Your User

You can keep using the same private submission link. There is no extra step in Slack.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The report of 24 November 2026 described a second session starting when a private submission arrived for an active conversation. Two cases simulate authorized submissions for a channel and a thread. Each checks for one notification to the matching session and no second start. Separate cases check a request without permission and a conversation copied from another machine. The fixtures use made-up data and send nothing to Slack. Two cases are expected to fail without the change.
