<!-- bump: patch -->
## What Changed
Two fixes to the safety gate that checks tool calls reaching outside services.

First, a Threadline send addressed to one of the agent's own running sessions is now refused straight away. Threadline only reaches other agents, so such a send could never arrive, yet it used to be treated as an outside operation and raise an approval request. The refusal now says plainly that nothing was sent and names the route that works: the agent's own session message route (POST /messages/send to that session). Whether the recipient is one of the agent's own sessions is decided from the live session list (the session's own name, or the agent's name followed by a slash and the session), never from how the name looks. A bare label that could also be another agent's nickname is never treated as one of the agent's own sessions. A send to any other agent, including one whose name resembles a session's, is gated exactly as before.

Second, while the owner's app approvals are still being set up, a tool call's one-time approval request is no longer saved. No device could show it, and the call was refused anyway, but every such request still took one of the three places for waiting requests. Once those three places were full, every other session's asks were refused too. Now the call is refused at once and nothing is stored. A change the owner asks for still waits through setup as before. The trade-off: a tool call refused during setup leaves nothing waiting, so once approvals are turned on the session asks again. The list of approval requests also shows a request whose time has run out as expired instead of open.

## What to Tell Your User
One of the agent's sessions had stopped being able to message the others, because of a safety check that misread messages between its own sessions as messages to outside services. That is fixed, and those messages now go the right way. You do not need to do anything.

## Summary of New Capabilities
No new capability. The gate gives a clear, immediate answer in two cases where it used to file approval requests nobody could act on.

## Evidence
Live Studio state on 2026-12-08: the Identity session's Threadline sends to other Echo sessions were refused with "There are already 3 requests waiting for app approvals to be turned on". GET /trust/requests showed the three waiting device requests, all raised by other sessions' tool calls, plus a fourth past its expiry that still read open. Unit and HTTP tests cover both sides of each fix: own live session refused versus another agent gated, setup-state gate request not stored versus an accepted surface still saving and delivering, and an expired request listed as expired without anything being recorded.
