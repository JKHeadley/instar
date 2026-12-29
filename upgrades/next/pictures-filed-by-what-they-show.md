# Pictures are filed by what they show

## What Changed

The model that files a person's messages cannot open a picture, a voice note or a file. It filed them by the mark in the text, which is the same for all of them. Now such a message waits for the agent's answer, up to 30 minutes, and is judged with it. The answer is never quoted as the person's words. Without a useful answer the message stands as a request of its own, marked as not read. A picture without words that was sent together with another message belongs to that message. A filed message can be judged again; the earlier verdict stays readable.

## What to Tell Your User

When you send me a picture, a voice note or a file, I now sort it by what it shows, not by guessing. Something you ask for in a picture no longer disappears under an older request.

## Summary of New Capabilities

- Messages with an attachment are filed with the agent's answer to them.
- `POST /intent/messages/judge-again` has one filed message judged again.

## Evidence

A private replay of messages that were filed wrongly and of others that were filed rightly, read by a second session. New cases in the unit and integration files of the request record.
