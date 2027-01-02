# Notes stay in sight, messages report their arrival and guides name what you need

**Change class:** correction — corrects: observed: Claude Code loads only the first part of its auto-memory index into a session. Rules at the end of a long index stopped reaching new sessions, and nothing said so.; The receiving computer found an internal message in the destination conversation, while the record of the sending computer still said only that the other computer had received it.; On a fresh Ubuntu computer the first command failed before setup could ask a question because npx was missing. — surface: the regular memory clean-up and two built-in jobs and internal message records on paired computers that run the same agent and public installation guides and homepage

These three small changes share no file and are tested together.

A cook pins recipes to a board, but only the upper part of the board can be seen from the stove. New notes pushed the allergy rules down behind the cupboard, and nobody noticed. Now the weekly tidy-up looks how full the visible part is, files finished notes in a folder, and keeps every warning where the cook can see it.

You send a postcard to your cousin, and the post office only tells you that the other town has it. Now the postman there looks into the mailbox and sends one short word back when your card lies in it. If you are not at home, he tries once more. He never throws in a second card.

A model kit says: glue the wings on. But no glue is in the box, and the child finds out with the wings in hand. Now the first line says that you need glue and where to get it, and only then come the wings.

To undo all three, revert the change.

## The memory clean-up also looks after the index that Claude Code loads at the start

An agent can keep two collections of notes. One is its own MEMORY.md. The other belongs to Claude Code, which reads an index of it at the start of every session.

That index has a limit: 200 lines or 25,000 bytes, whichever comes first. What stands behind the limit is not loaded, and nothing says so. An agent can write down a rule and never see it again at its start.

The regular memory clean-up did not look at this index. Now it measures it and makes room shortly before the limit. It may shorten a line if the linked file holds the detail, or copy a finished line into a second file and check the copy before taking the line out. A rule that forbids something must stay in the visible part with its exceptions. If there is no safe way, the agent changes nothing and says so in its note to the next session.

The second repair is about where a new note goes. An export rewrites the upper part of MEMORY.md. Two jobs asked the agent to add what it learned, without naming the place. They now say: at the end, below the line that the export leaves there.

To undo the change, revert it.

## Record when an internal message reaches a conversation

The sending computer can now record that an internal message reached its destination conversation. You do not need to change any settings. A match means the message appeared in the conversation history. It says nothing about whether anyone read it or acted on it. The check does not send the original message again.

Imagine that one computer sends a question to a conversation on another. The second computer can accept the question while the conversation is still busy. The first computer used to stop tracking progress at that point. Now the second computer can tell it when the question appears in the conversation history. A question that appears just before its time runs out gets one last check.

If the sending computer is restarting, the other computer can try once more to return the confirmation. If both attempts miss, or one computer still runs the older software, the record can still say only that the other computer received the question. That alone is no reason to send a second copy.

To undo this change, restore the previous software on both computers. This leaves the existing conversation history in place.

## Show what to install before starting Instar from a terminal

On a fresh Ubuntu computer the first command failed before setup could ask a question because npx was missing. The command starts with npx, a tool that comes with npm. A computer can have a terminal and still lack that tool. The old guide left the reader to work out what the short error meant.

For terminal setup, install Node.js 22.13 or later with npm and npx. If you have neither Claude Code nor Codex, use npx instar@latest install to install the tool you choose and sign in. If you already have one of those tools, use npx instar. The Mac app has its own setup.

The two commands lead to different starting points. The longer one can install the chosen AI tool. The shorter one can stop if that tool is missing. The installation guide and quick start now explain the choice before the reader copies a command. Both homepage examples link to the Node.js download.

Opening a guide does not install software, sign in or change an account. The reader chooses whether to continue. The screenshots show the instructions on phone and desktop widths. They cannot establish that an agent replied on a clean computer.

To undo the change, revert it.
