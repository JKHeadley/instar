# A relay report, a memory link and a landing no longer stop at half an answer

**Change class:** correction — corrects: observed: on 25 December 2026 the report said the agent was reachable while two sends failed on a machine without its own connection; on 25 December 2026 the links to facts saved before a compaction held a star instead of the time, and none of them led to a file; four hand-offs in seven days broke off because the one read of the pull request failed — surface: the relay description also says whether the server client of this machine is connected and the section "Pre-Compaction Saves" of the memory index and src/monitoring/greenPrOpenPrList.ts

These three small changes share no file and are tested together.

If a message fails to send, your agent can now check whether the server on this machine has its own connection. Another machine may be keeping the relay open. This detail helps the agent investigate a failure without promising that a message will arrive. Nothing changes on your phone.

Before a long conversation is folded into a summary, the agent can save important facts in small files and list them in its memory index. The links in that list did not lead to the files. New links do. A fact that could not be saved is no longer listed. Links written earlier stay as they are.

When a change has passed its tests, the agent asks GitHub about it once more and then lands it. If that one question got no answer, the agent gave up at once, and the next test run started on the old version. Now the question is asked a second time at once. If that fails too, everything goes on as before.

To undo all three, revert the change.

## The relay report also says whether this machine has its own connection

On 25 December 2026, two messages failed to send from a machine without its own relay connection. When the agent checked the channel report, the relay was listed as working. The report named another machine and explained what would happen if that machine went away. It said nothing about the connection on the machine where the sends had failed.

An agent can run on several machines. One machine can keep the agent reachable while the server on another machine has no connection of its own. When the local server was connected, the report already named this machine. When it named another machine, the agent could not tell whether the local server had a relay client that was not connected or had no relay client at all.

The report now keeps the original explanation and adds one sentence about the server that answered the question. An agent investigating a failed send can read both facts together. The new sentence describes only the local server at the time of the check. A different program may have its own connection. The report cannot say whether a particular message will arrive, and it changes nothing about how messages travel.

To undo the change, revert it.

## Links to facts saved before a compaction lead to their files

A long conversation does not fit into the memory of the agent for ever. From time to time it is folded into a short summary. Before that happens, the agent can write down a few facts that it must not lose. Each fact goes into a small file, and a list gets one line for each file, with a link.

The links were wrong. Each file has the time of saving in its name. The link had a star in that place, as if somebody had written "the letter from some day" on an envelope. A person or a program that follows the link finds nothing, although the file lies right there. And when a file could not be written at all, the list had a link for it all the same.

Now the step that writes the file says which name it used, and the list takes exactly this name. If a file could not be written, there is no line for it. If none could be written, the list is left alone. Old lines stay as they are, and nothing about the files changes.

To undo the change, revert it.

## A failed read at the moment of landing is asked once more

When a change has passed all its tests, the agent asks GitHub about it one last time and then lands it. While that happens, the test line waits, so that the next test run starts on the newest version of the program.

Sometimes that one question gets no answer, because the network fails for a few seconds. Until now the agent then gave up at once and let the line go on. The change was offered again a minute or more later. By then the next test run had started on the old version, and on 25 December it had to be thrown away and started again. That cost about three and a half minutes.

In seven days this happened four times.

Now the agent asks a second time at once, while the line is still waiting. If the second question is answered, the change lands as if nothing had happened. If it fails too, everything goes on as before: the change is offered again later.

Nothing is made easier for a change that is not ready. The second answer goes through the same checks as the first. An answer that can be read is final, also when it says that the change is closed. And there is never a third question.

It is not certain that the second question will always help. If the network is down for longer, the line waits up to half a minute more than today.
