# Folded chats no longer come back as loose rows in the app

## What Changed

For the paired app of the owner, `GET /telegram/topics?scope=pool` leaves out the chats that the list keeps folded. The rule is the same one: a record says that no message of a person was found, nothing was written since, and nothing keeps the chat in sight. A project, a fixed chat, a pin, something unread, a running session or a line of a person each keeps it in sight.

The topics answer knows two more reasons to keep a chat: an open question to the owner, and a place the owner gave it. An open question is an open notice, a promise that waits for an answer or a permission, or a card on the Work Board that is not closed.

What cannot be read keeps every chat in the answer.

The end is built in. An app that knows the mark asks with `foldMark=1`. It gets every topic in the same order, each folded one with `quietAgentChat: true`, and `foldsQuietChats: true` beside the list. No further change of the server is needed for that.

The switch `mobilePairing.native.foldedTopics.enabled` is on. Set to false it names every chat again at once.

## What to Tell Your User

Old chats of the agent itself no longer stand loose between your conversations in the app.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: Topic Management counts on 2 January 2027 before 17:30 Pacific which chats the app is still told of, and a look at the Mac app and at a simulated iPhone follows in the same time. Eighteen cases cover this. Fourteen of them fail without the change, each on an assertion. Four cases cannot run without the change, because they call the new function and the new class; they are never called proof.

One case reads the topics as the app does, in both forms of the address, without the mark and with it. It also holds that a browser, the agent and another machine get the same answer as before. Ten cases each give a folded chat one reason to stay, for example a new message, a pin or something unread, and find it named. One makes the sources unreadable one after the other and finds every chat named. One lets another machine speak, fall silent and speak again: it is asked once in ten minutes, its last word stays, and the answer does not change by a single byte. One starts the real server.
