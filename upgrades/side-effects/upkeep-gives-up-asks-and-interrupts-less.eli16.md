# Updates, the disk notice and the watchdog give up, ask and interrupt less

**Change class:** correction — corrects: observed: between 2026-12-11 and 2026-12-24 updates failed nine of nine times on a slow line, thirty-three disk notices offered a cleanup the agent does by itself, and five reports said that the session watchdog interrupts tool servers — surface: updates, the disk notice and the tools of a session

These three small changes share no file and are tested together.

An agent looks after itself: it updates itself, keeps its disk free and stops commands that hang. In three places it was wrong. It gave an update only two minutes, which a slow internet line can never manage, and began from zero every time. It asked its owner to clear up a disk although it was already doing that itself. And it stopped some helper programs that look idle but are only waiting for work.

Now an update has ten minutes, the disk notice asks only where the owner's help is really needed, and the waiting helpers stand on the list of programs to leave alone.

## An update finishes on a slow line

An agent updates itself. It downloads the new version, installs it beside the old one, checks it, and only then changes over. The first step, download and install, had two minutes. After that it was cut off.

On a fast line two minutes are plenty. On a slow one they are not. One agent needed more than five minutes just for the download. So every try was cut off, and the next one started again from zero. It tried nine times and failed nine times. Such an agent stays on its old version for ever, and no repair reaches it.

It is like a bathtub that you may fill for two minutes only. With a thin pipe it is never full, and each time somebody pulls the plug and you start again.

Now this step has ten minutes. That is twice what the slow line needed. More would not be good: the request that starts an update waits fifteen minutes in all, and one whole try should fit into that.

There is a price. If the download really hangs, the agent notices later. In the worst case three tries take about thirty-three minutes instead of nine. The agent keeps working on its old version all that time, because the change-over comes only at the very end.

To undo the change, revert it.

## The disk notice offers only what is left to the owner

An agent watches how full the disk of its machine is. When space gets short, it first clears things that can be made again, such as downloaded packages. If that is not enough, it writes a notice to its owner.

At the end of this notice stood an offer: reply with these words, and I will clear so and so much. That made sense where the agent may not clear anything by itself. But it also stood there when the agent does clear by itself. Then it asked a person for something that was the agent's own work. This happened thirty-three times in two weeks.

It is like a dishwasher that is running and at the same time asks you to please do the dishes.

Now the offer comes only where the automatic cleanup is switched off, or where it only practises. Practising means it works out what it could clear but removes nothing. In both cases nothing would happen without a word from the owner, so there the offer is right.

Everything else in the notice stays. It still says how much space is left and which folders are the biggest. Whoever writes the words anyway is still served.

To undo the change, revert it.

## The watchdog leaves tool servers alone

An agent starts commands while it works. Now and then one of them hangs and never ends. A watchdog looks for commands that run very long and interrupts them, so that the agent does not wait forever.

Some helpers run long on purpose. A tool server is one of them: it sits there and waits until the agent needs its tool. A language server is another: it reads code and answers questions about it. They look like hung commands, because they do nothing for a long time.

So the watchdog has a list of helpers it must leave alone. The list knew tool servers with names like foo-mcp-server. It did not know a server whose file is simply called mcp-server, and it knew no language server. Those were interrupted. The agent then had to work without these tools until its session ended.

It is like a night guard who sends everybody home who sits still, also the porter whose job is to sit and wait.

Now both are on the list. The entry is narrow on purpose. A test file called mcp-server.test.ts is not a server. If such a test hangs, the watchdog still stops it. All other commands are judged as before.

To undo the change, revert it.
