# A pause that names a project pauses that project, and not the conversation it was written in

Your agent works in several chats, one for each project. If something goes wrong in a chat, you can write "stop", and the work in that chat ends.

For less exact words there is a judge. It reads your message and decides: is this a stop or not? But it knows only one answer to a yes: end the work in the chat the message stands in.

That is wrong if you write in the kite chat: "Please pause the Garden Planner project." You mean the garden. The judge could end the work on the kites, and the garden work would go on.

Now the server looks at your message first. Is it a plain order to pause, and does it name exactly one project? Then that project is paused, its work ends, and the kite chat goes on. You get one line that says what happened and how to undo it. The garden chat gets a line too, without your words, because other people may read there.

"Pause work here" pauses the project of the chat you are in.

Sometimes the name fits two projects, or none. Then nothing is ended by guess. The agent in your chat gets your message at once and reads it.

And if you only mention another project, as in "stop, you are deleting the Garden Planner folder", the work in your chat is interrupted and your message is put in front of it. It is not ended. If you want it ended, write "stop".

To undo the change, revert it.
