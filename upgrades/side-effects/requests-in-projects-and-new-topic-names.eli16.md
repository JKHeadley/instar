# A request finds its project, and a topic gets another name when asked

**Change class:** correction — corrects: observed: on 27 December 2026 a request that named no project stood in the request record without one, because the model that judges it was never shown the projects; on 27 December 2026 a new name the owner had asked for could not be given to a topic, because no route reached the function that renames — surface: the project of such a request in the record and in the lists and the name of a topic in Telegram

These two small changes share no file and are tested together.

The agent keeps a record of what its owner asks for. A request that named no project often stood in none. Now the nightly question about it carries the list of real projects, and the model picks one or says "none". The choice only sorts; it starts nothing and sends nothing.

You can ask the agent to give a conversation another name, and it does so itself. If Telegram does not confirm the name, the agent says so and nothing changes.

To undo both, revert the change.

## A request finds its project

The agent keeps a record of everything its owner asks for. Each request should stand in the project it belongs to, so that one can open a project and see what is still owed there. Many requests stood in no project at all.

The reason was simple. A model reads each request and was asked which project it belongs to. But nobody ever showed it the list of projects. So it left the field empty, or invented a name that no project has.

Every night the same model already looks at each open request to say how far it is. Now it gets the list along with that question: the name of each project and one line on what it is for. It picks one, or it says "none".

"None" is a good answer. A request in the wrong project is worse than a request in no project, because nobody would look for it there. An answer that is not on the list counts as "none" too.

Three things come first and are never put to the model: a project the owner named, the project whose conversation the request came from, and a project the request already has. A project from a private conversation never appears on the list, and a request from a private conversation gets no list at all.

The choice only sorts the request. It starts nothing and sends nobody a message.

To undo the change, revert it.

## A topic gets another name

Conversations with the agent lie in topics, and every topic has a name. Over time a topic becomes something else than what it was called at the start. Then the owner says: please call it something else.

Until now the agent could not do that. It could create topics and it renamed a few of its own, but there was no way to give any other topic a new name.

Now there is one. The agent sends the new name to its server, the server asks Telegram, and only when Telegram has taken the name does the answer say "renamed". Afterwards every list shows the new name, on the other machines too.

Some things are refused, and nothing is changed then. An empty or invisible name. A name that is too long for Telegram. A topic the server does not know. A name that another topic already has, because the agent finds topics by their name and would then write into the wrong one.

If the topic already has the name, Telegram is not asked at all, so no second notice appears in the conversation. If Telegram does not confirm the name, the answer says so.

With several machines only one speaks on Telegram. If another one is asked, it says which machine to ask.

To undo the change, revert it.
