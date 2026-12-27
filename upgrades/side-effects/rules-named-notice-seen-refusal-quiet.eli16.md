# Shared rules that reach nobody are named, a backup notice is seen, a refusal wakes nobody

**Change class:** correction — corrects: observed: in December 2026 parts of a shared intent file were written, looked in force and were never handed to a session; found only by reading the file back through the program; in December 2026 an agent whose online backup was switched on had never sent a copy, and the one message about it stood in a conversation nobody has ever written in; in December 2026, read in the shipped code and shown by a failing test, a notice that another agent had refused a message was turned into chat text and handed to a session — surface: GET /intent/org and the start text of a session and the message to the owner about the online backup and messages between agents

These three small changes are tested together. Two of them touch one common file, in different places.

If your organization has a file with shared rules, your agent now sees which lines of it do not get through, for example a plain sentence that is not a list item. It names the line, so you can repair it. A long list item that goes on in the next line now arrives whole.

If your agent has its online backup switched on but no copy has ever arrived, it now tells you, in the conversation you wrote in last, and again after a week if you do not answer. Before, this message could stand in a conversation you never open.

When another agent refuses a message from your agent, it may send back a short notice. Your agent used to read that notice like an ordinary chat message, which could start a session for nothing. Now it puts the notice aside quietly. Showing you such refusals comes later.

To undo all three, revert the change.

## Lines of the shared rules file that reach no session are named

An organization can write down shared rules for its agents in one file. Every new session of an agent gets these rules at its start.

A small program reads the file. It understands lists under a few known headings. If somebody writes a plain sentence instead, or uses another heading, the program skips it. It did so without a word.

So a rule could stand in the file, look right, and never reach the agent. Nobody noticed. We found it only because somebody checked what really arrived.

Now the program says what it skipped. It names the section and the number of the line. The agent sees it in one short line at its start and can tell you.

One more thing is repaired. When a list item was long and went on in the next line, only the first half arrived. Now the whole item arrives.

The program still does not guess. It does not make a rule out of a sentence. It only says that the sentence did not get through.

To undo the change, revert it.

## An online backup that never received a copy is told in a conversation the owner uses

Your agent can keep a copy of its memory online. If your computer breaks, the agent can be brought back from it.

One agent had this switched on, but no copy had ever arrived. It noticed, and it wrote about it, once. The message went into a conversation in which nobody had ever written. And it said that there was nothing to do.

Now this case gets the reminder that exists already for agents without any backup. It says that everything lies only on your own computers. You can answer "set up the backup" or "no backup". If you do not answer, it comes again after a week.

The agent looks at what has arrived, not at whether it has tried to send something.

The message now comes in the conversation you wrote in last. If you have a conversation with your Chief of Staff, it still comes there.

One more sentence was wrong. If you had switched the backup off after a message, the agent could write "My online backup works again." It no longer does.

To undo the change, revert it.

## A notice that a message was refused no longer starts a session

Your agent can write to other agents. Sometimes another agent refuses a message, for example because it was not encrypted. It can then send back a short notice: “refused”.

Your agent did not know this kind of notice. It read it like an ordinary chat message. So a session could start, think about the notice and perhaps answer it, although nobody had asked anything.

Now your agent recognises the notice by its type and puts it aside. No session starts and no answer goes out. Nothing in the notice is believed, because its signature is not checked yet.

A later change will check the signature and then show you that a message was refused. Ordinary messages are not affected, also when they talk about such a notice.

To undo the change, revert it.
