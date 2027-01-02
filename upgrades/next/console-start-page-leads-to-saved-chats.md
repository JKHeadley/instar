# The start page leads to your saved chats when the agent cannot be reached

## What Changed

When the agent cannot be reached, the start page says so and shows one button that leads to the chats saved in this browser. When the agent is silent for five seconds, that button is added and the button to unlock stays.

## What to Tell Your User

When your agent cannot be reached, the start page of the web console now leads to the chats saved in your browser.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chromium with an invented server and an invented chat: with the server gone, and with the answer 530 of a tunnel, the start page showed the sentence and the button, and the button opened the list of saved chats. Before: only the button to unlock. With nothing saved there was no button. When the server answered with the error 500 or after three seconds, the page was the one of today. When it answered only after six and a half seconds, the button to unlock stayed and the button to the saved chats was added after five. When the server came back, the ordinary page returned by itself after about two seconds.
