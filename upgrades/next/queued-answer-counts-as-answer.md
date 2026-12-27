# An answer that waited in the queue counts as the answer

## What Changed

A queued answer of a session closes the waiting message, like an answer sent at once.

## What to Tell Your User

You could read that your message was not answered although the answer had arrived. That happened when the answer had waited while the server started. Now it counts. You need to do nothing.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The whole road with the real script, the production start and the real watcher: server gone, answer queued, server back, answer sent once, waiting message closed, no notice five minutes later. Only Telegram itself is a stand-in. A queued answer of a known session is recorded as the agent and closes the waiting message. A queued message without a session, or with a session nobody knows, is sent, recorded as the server, and leaves the message open.
