# The end of an only session is seen, and the hourly test keeps its model

**Change class:** correction — corrects: observed: on 28 December 2026 the only session of a trial agent had ended and still stood as running in the session list 45 seconds later, and the hourly test run of main on 28 December 2026 was red without a failed test, because the host of the test model refused the download four times — surface: the session list, and the test runs of main at GitHub

These two small changes share no file and are tested together.

An agent asks tmux, the program that holds its conversations, whether one has ended. With no conversation left, tmux answers in other words, and the agent did not know them: its only conversation counted as running for good. Now it knows them, and every unclear answer still keeps the conversation.

Some tests need a small language model. Every part of the hourly test run fetched it anew from another provider, and when that provider refused, the run was shown as red although no test had failed. The model now stays in a store at GitHub, and the provider is asked only when the store is empty. The agent itself does not change.

To undo both, revert the change.

## The end of the only session of an agent is seen

Each conversation of an agent runs in a small window of a program called tmux. From time to time the agent asks tmux whether a window is still there. If tmux says it is gone, the conversation is closed in the list and its place is free for the next one.

tmux has two ways to say "gone". When other windows are open it names the missing one. When no window is left at all it only says "no current target". The agent did not know that second sentence. It took it for an unclear answer, and with an unclear answer it is careful and keeps the conversation as running.

So an agent with a single conversation never noticed that it had ended. That was seen on 28 December 2026 in a trial. Agents with several conversations do not meet it, but every new agent starts with one.

Now the sentence is on the list of clear answers, and there is one list for all places that ask. It counts only when it is the whole answer. When tmux cannot be reached, the agent still keeps the conversation, because that says nothing about it.

## The hourly test of main keeps its test model

Once an hour, GitHub runs all tests of the main version of this program. A few of these tests work with a small language model that turns sentences into numbers. It is about ninety megabytes in size and lies on the computer of another provider.

Until now, every part of the test run fetched this model anew. There are nine parts, so it was fetched nine times for every run. Most of the time that works. On 28 December 2026 the provider answered one of the nine parts with "too many requests", four times in a row. That part could not start a single test, and the whole run was shown as red. It looked as if the program was broken, although no test had failed.

GitHub offers a store in which a run can keep files for the next one. With this change the model lies there. The first run puts it in, and the later ones take it out without asking the other provider. Only when the store is empty is the provider asked again, in the same way as before.

Every file of the model has a known fingerprint, and the program compares it before any test uses the file. A wrong or half copy is therefore noticed and not used.

Test runs of changes that are not yet part of the program use borrowed machines. They read from the store as well, but they save nothing there.

For people who use the agent nothing changes.
