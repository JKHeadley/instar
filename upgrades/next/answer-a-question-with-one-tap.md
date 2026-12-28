# Answer a question in Telegram with one tap

## What Changed

When your agent asks you something in Telegram, the possible answers stand as buttons under the message.

## What to Tell Your User

When I ask you something in Telegram, you can tap your answer under the question instead of typing it. The message then shows what you answered. Typing still works, and a tap is worth exactly as much as a typed answer.

## Summary of New Capabilities

- A "What I need from you" section that ends with the exact replies gets them as buttons by itself. Where the replies are not clearly named, the message goes out as text.
- An agent can also name 1 to 4 answers with `--answer`, for example "Done" and "Not now".

## Evidence

The reading of the section was tried on 409 real messages with such a section. The cases use the real reply route and the real Telegram adapter; only Telegram's network is replaced.
