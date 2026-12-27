# The conversation list no longer names a machine that keeps no conversations

## What Changed

The conversation list no longer names a machine as missing when that machine keeps no conversations at all.

## What to Tell Your User

If the list says that a machine did not answer, conversations can really be missing there. A machine without any conversations is no longer named.

## Summary of New Capabilities

None; an existing list became more exact.

## Evidence

After the installation the list of an agent with several machines is opened once: no machine is named that answers with the proof of an empty list. A second machine that answers "switched off, and nothing kept" makes the list complete with no gap named. The same machine without the proof stays a gap with the reason off. An ordinary error 503 with the same words stays a gap. On a real server the proof is sent only while the folder is clean: a stored Slack log, a Telegram agent folder or an app conversation folder each take it away.
