# Codex notes follow the work, and practice folds read the transcript

**Change class:** correction — corrects: observed: in December 2026 the running notes of a conversation on Codex followed only its messages, not its work; in December 2026 a practice fold did not begin while the token ledger of a busy agent was behind — surface: the running notes that come back after a shortening and the practice folds of the context budget, and their log

These two small changes share no file and are tested together.

A long conversation on Codex keeps better track of its goal and its latest progress, also after it was shortened. Its notes now follow the work as well as the messages. All conversations share the same daily allowance for notes, so a refresh can sometimes come a little later than before.

Your conversations keep their whole context. Beside them, your agent practises whether a shorter context would lose anything you said. It can now do so also when its token counter is late, and its log names the kind of mistake it found, without any words of your conversation. During a practice a new message can wait a few minutes, as before.

To undo both, revert the change.

## A conversation on Codex keeps running notes from its real work

An agent can work on something for hours. When the conversation becomes too long, it is shortened, and the agent goes on from a summary. So that nothing important is lost, it also keeps short running notes beside the conversation: what the goal is, what it is doing, what was finished last. After a shortening it gets these notes back.

The notes are written from two sources: the messages, and what the tools of the agent answered while it worked. An agent can run on different engines. For an agent on Codex the second source was left out, by one line that let only Claude Code through. Between two messages its notes stood still, even when hours of work had passed.

Now the notes follow the work there, too. The agent looks up the record of its own running session, in the home of the account it runs on. The record must carry the number of exactly that session; anything else is refused and counted. From the record it reads only the names of the tools and their answers. Messages and thoughts are not read here. Passwords and keys the agent knows are taken out of the whole answer before it is shortened.

All conversations on one machine share one daily allowance for these notes. It stays as it is. With more conversations in it, some notes can come later in the day than before.

To undo the change, revert it.

## A practice fold reads the size of a conversation from its transcript

A long conversation costs more with every answer, because the agent reads all of it again. One day it may be shortened earlier, by a summary the agent checks itself. Before that is ever switched on, the agent practises: beside a real conversation it writes such a summary, asks questions about what was said, and counts what would have been lost. Its context stays as it is.

A practice asks the working session for one more answer, two when the first is sent back; a message that arrives meanwhile waits until that answer is given, at most five minutes each time. That was so before; it can now happen more often, up to the limit of ten practices a day on one machine.

To know whether a practice is worth it, the agent must know how long the conversation is. It asked a counter for that, and on a busy computer the counter can be some minutes late. Then the practice did not begin. Now the agent looks into the record of the conversation itself, which holds every answer at once.

The notes on each practice say more, too. They name what kind of mistake was found, and for each question whether the summary held the answer at all. The notes hold no words of the conversation, only counts and names from a fixed list.

To undo the change, revert it.
