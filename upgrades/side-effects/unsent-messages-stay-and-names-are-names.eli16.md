# Messages not sent yet survive an ended sign-in, and a long heading is no name, and a card shows the answer it was given

**Change class:** correction — corrects: observed: on 26 December 2026, with the real page code and an invented server, a waiting message was deleted without a word when the sign-in ended while the page was open, when one read was refused, and when a late answer of an earlier sign-in arrived; on 26 December 2026 the guide of one agent told every session "I am If this conversation is ...", because a rule stood as the first title in AGENT.md; in December 2026 an owner answered the card about caring for a machine, saw nothing change on it, and could not tell that the answer had been taken — surface: the dashboard console, its unlock page and its saved messages and the guide names the agent, or its project where AGENT.md gives no name and the cards with buttons for machine care, a restart, a quiet conversation and recommended services in Telegram

These three small changes share no file and are tested together.

A message you write without a connection waits in your browser. When your sign-in ended, or the agent refused one small thing on the page, those messages were deleted and nobody told you. Now the page locks, says that your sign-in has ended, and keeps them. After unlocking they are sent, each one once.

Each session of an agent first reads a guide that says who it is. The name in it comes from the first title of the identity file. When somebody put a rule on top of that file, the rule was taken for the name. Now a long title is seen as a sentence, and the guide uses the name of the project.

When you answer a card from your agent in Telegram, for example about caring for a machine, a restart or a recommended service, the answer now stands under the card and the used buttons disappear. Before, the card looked the same as if nothing had happened.

To undo all three, revert the change.

## A sign-in that ends keeps the messages that were not sent yet

You can write a message in the dashboard while your connection is down. The browser keeps it, locked away, and sends it when the connection is back.

But there was a trap. If the agent stopped accepting your sign-in while the page was open, for example because the PIN had been changed, the page asked for the PIN and threw the waiting messages away. It did not tell you. The same happened when the agent refused just one small thing on the page. And if you had just unlocked the page again, a late answer from before could throw you out once more, and delete the messages as well.

Now the page looks at the reason. If your sign-in has ended, it locks, says so, and keeps what you wrote. Once you have unlocked it and the agent has confirmed that it is the same browser, the messages are there again and go out, each one once. If only one thing is refused, you stay where you are and that one thing says that it could not be read. Late answers from before are ignored.

One button is gone. It was called "Retry clearing saved messages" and also stood there when nothing had gone wrong. One tap on it deleted everything that was waiting.

If you withdraw a browser, its saved messages are still deleted, as before.

To undo the change, revert it.

## A rule on top of AGENT.md is not taken as the agent's name

Every agent has a file that says who it is, and a guide that each of its sessions reads first. When instar updates, it writes the agent's name into that guide. It finds the name by looking at the first title in the identity file. That works as long as the first title is a name, such as "Tessa".

One day somebody put a rule at the very top of the file, with a title of its own that began "If this conversation is ...". The update took that whole title for the name. From then on every session was told "I am If this conversation is ...", which says nothing about who it is and may make it think the rule is about itself.

Now a title of more than 40 characters is seen for what it is: a sentence and not a name. The guide then uses the name of the project, as it already did for agents without any title. Agents with an ordinary name notice nothing. A guide that already carries the wrong name is put right by the next update, without anybody doing anything. Anyone with a very long name can write it in the identity file as a line that begins with "**Name**:".

To undo the change, revert it.

## A card shows the answer that was given to it

Sometimes your agent asks you something with a card in Telegram, for example whether it may care for a machine. You tap a button.

Until now the card then looked exactly as before. A small note appeared for a moment, and if it came too late, Telegram did not show it at all. So you could not tell whether your answer had arrived.

Now the answer is written under the card, for example "You said no to this restart." The used buttons go away. If a list asks about several services, only the buttons of the answered one go. If your answer could not be saved, the card stays as it is, and you can tap again.

When you tap a card whose time is over, it says so, and its buttons go away too. A card the agent does not know, for example one from before a restart, is left alone: the agent then does not know whether it was answered, and it says nothing it does not know.

To undo the change, revert it.
