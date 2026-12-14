<!-- bump: patch -->
## What Changed
The check that runs before an agent sends a message flags links on hosts it does not recognise, so that made-up links never reach a person. Its stated test is whether the link appeared in actual tool output in this session, but it could only compare against a fixed list of hosts. A true link read from a record and fetched earlier in the same session was refused, and the link was dropped from a request to the owner. The message hook now passes the session's transcript to the check. A link that appears whole in an earlier tool result is accepted. A link that is only in the agent's own words, only in a helper agent's report, or only part of a longer link is still flagged. The check still never opens or fetches a link.

## What to Tell Your User
When I ask you for something, the link to it now stays in the message, as long as I actually read that link from a real source earlier in our work. Links I cannot point to a real source for are still held back, as before.
