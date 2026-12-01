# Starting a project chat that is already filed under its project

## What this is

When an agent opens a new Telegram chat for a project, it currently has to do two separate things: create the chat, then tell the project list which chat belongs to the project. If the second step is missed, the chat exists but never shows up under its project on the owner's phone. That is exactly what happened with the Project Momentum chat earlier this week.

This change lets the agent do both in one request. It passes the project's name in the list and the version it last read, and the server creates the chat and files it under the project before saying "done".

## What already exists

The chat-creation request already exists and is used for issue chats and ordinary chats. The project list already has a safe way to update a record that refuses the change if someone else edited the record in between. This change reuses both rather than adding anything new.

## What is new

The server now checks, before it creates anything in Telegram, that the project exists and is active, that this machine is the one currently allowed to write to the shared project list, and that the version is still current. Only then does it create the chat. Right after, it checks again that it is still the writing machine and files the chat under the project. Only after that does it send the chat's first message and report success.

## Safeguards in plain terms

- A chat with the same name is never assumed to belong to the project. Names can collide, so the server reports the existing chat's number instead and leaves the decision to an explicit, checked update.
- If anything goes wrong after the chat was created, the reply always includes that exact chat number, so a retry never opens a second chat.
- If the project was deleted and a different record took its name while the chat was being created, the chat is not filed under the newcomer; the server reports the chat number instead.
- If someone else changed the project record at the same moment, the server reports a conflict and the current version rather than overwriting.
- Asking again for a project that is already filed returns the same chat, and says clearly if the first message never went out.
- Success is only reported after the server reads the filing back from storage, and a chat number already filed under another project is refused.
- One known gap remains, shared with every change to the project list: a machine that loses its writing rights mid-save can still finish that save. It is tracked as its own fix.
- The reply now says a first message was sent only when it really appeared in the chat; a message the quiet-notification rules held back is reported as held.
- Creating a chat gets the same longer time allowance as sending a message, and if it still finishes too late the chat number is written to the agent's problem log (whether the late finish succeeded or failed), and the note says plainly when the chat still needs filing, so nobody opens a second chat by retrying blind.
- Ordinary and issue chats work exactly as before. Chief of Staff monitoring is not touched.
- If the chat finishes after the request has already timed out, the recovery message now names the chat by its verified name when one is known, or says the name is unresolved, next to its number.

## What a reader needs to decide

Nothing for the owner. This is agent-side plumbing, reversible by reverting the change, with no data migration.
