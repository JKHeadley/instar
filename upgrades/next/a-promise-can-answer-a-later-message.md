# An open promise can be given the message it answers afterwards

## What Changed

`PATCH /commitments/:id` takes `{"answersMessageId":"<message id>"}`, alone in the body. The server checks that the message exists in the conversation of the promise, that a person wrote it, and that it is the same person if the promise already names one. Then it adds the message to the promise, each one once. A list ends at one hundred, which only cuts off a damaged one. Anything else is refused with a reason, and nothing is written. The review of requests and the review of promises both read the list.

## What to Tell Your User

If you write about the same thing twice, your agent can keep both messages under one promise. You no longer get a second card for the same wish.

## Summary of New Capabilities

An agent can give an open promise the message it answers with PATCH /commitments/:id and answersMessageId.

## Evidence

The eleven planned cases show it before the merge. After the installation the session that ordered it gives two open promises their message. The next report must no longer name those requests, and the number of cards must be the same as before. It also counts how often a link is refused. Eleven cases fail without the change. A promise made without a message gets one later, the request then shows the promise, and the number of cards stays the same. Two messages can show the same promise, also when it lives on another machine, and it counts once for each. An invented message, one the agent wrote, one from another conversation or another person, and a finished promise are refused and change nothing. Links sent at the same time lose none. The eleventh message arrives whole on the other machine, and the hundred and first is refused. An older owner that ignores the field is reported as not applied.
