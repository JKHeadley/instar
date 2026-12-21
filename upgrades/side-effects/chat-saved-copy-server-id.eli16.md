# The Chat Page's Saved Copy Carries the Server's Message Id

**Change class:** correction — corrects: observed: on 20 December 2026 a message sent from the dashboard's chat page could be painted twice, the page's saved copy beside the server's row, whenever the server's row carried no browser mark, and the page's same-words rule could hide a different send of the same words (Operations' replays at the paint call) — surface: dashboard Chats page

## What this is

When you send a message from the dashboard's chat page, the page shows it straight away from a copy it keeps while the send is on its way. When the agent's server has the message, its own copy comes back to the page, and the page should then show one message, not two. The page recognised the server's copy by a mark saying "this browser sent it". When the server could not add that mark, both copies showed together for a moment, until the send was confirmed.

## What changes

The page now gives its copy the same id the server gives the message. The server builds that id from the browser's id and the send's own request number, so the page can work it out too. The page works the id out the moment it shows its copy, so when the server's copy arrives with that id the page replaces its own at once, mark or no mark, whichever arrives first. Two different messages, even with the same words, keep different ids, so a second message with the same words now shows straight away instead of being taken for the first.

## How to undo it

Revert the change.

## Seen before

- **Searched:** past failures of the chat page test, and how the page matches its copy with the server's
- **Found:** the test failed three times in a month on the busiest test machine; the double display was reproduced on 20 December
- **Differs:** matches by the server's own id instead of a mark the server sometimes cannot add

## What to decide

No action is needed from the owner.
