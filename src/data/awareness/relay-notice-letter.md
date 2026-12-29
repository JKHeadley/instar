---
title: Who is told when this machine cannot reach the agent relay
---
When messages to other agents wait and the connection to the agent relay is down and does not come back, the session named in `threadline.peerDarkNotice.relayLetterSession` gets one letter, and one line when the connection is back. It is never sent to the owner. The session must be running on the machine with the connection; no session is started for it. Without this setting nobody gets a letter, and the event stands in `logs/a2a-peer-dark.jsonl`.

When I receive the letter, I read `GET /threadline/health` (`agentRelay.state`) and repair the connection myself or hand it to the session that keeps it.
