# The chat list opens at once, and a reading test does not race the clock

**Change class:** correction — corrects: observed: on 27 December 2026 the chat list over all machines took 2.02, 2.01 and 2.01 seconds in three reads, 0.015 seconds of it on the machine that was asked, because one silent machine holds up every refresh; on 27 December 2026 a test of reading in older messages was red beside a change that does not touch it, because it ran on the real clock — surface: the first page of the chat list over all machines and one test of the reading in of older messages

These two small changes share no file and are tested together.

The list of your chats now opens without the pause of two seconds that one silent computer used to cause. The chats of that computer stay in the list as they were last seen, and they are renewed as soon as it answers.

One test of reading in older messages no longer depends on how fast the machine is. The agent itself does not change through it.

To undo both, revert the change.

## The chat list opens at once when a machine is silent

Your agent can live on several computers. When you open the list of your chats, the computer you ask calls all the others and says: tell me your chats. Then it puts everything into one list.

Until now it waited politely for each of them. If one computer was asleep, it waited two full seconds, and it did so every single time the list was refreshed. The work itself takes a small fraction of a second. So the list felt slow although nothing was slow, only one was silent.

Now the computer remembers what each of the others said last time. If one does not answer quickly, it shows what it remembers and keeps listening in the background. When the answer comes, the next look at the list has it.

Remembering is only for the moment. Everything is checked again each time: a chat you deleted does not come back, a chat somebody may no longer see stays hidden, and what you have read stays read. If the other computer says no, its remembered page is thrown away at once.

If you scroll further down, the list waits as before, so that no chat is left out.

To undo the change, revert it.

## A reading test does not race the clock

When a conversation moves to another machine, the agent there first reads in the older messages. It does so in pages, and it stops after one second, so that nobody waits long. What is missing is read the next time, and the agent says how much that is.

One test checks that all messages arrive when there is time enough. But it measured with the real clock. On a busy machine one second can pass before four pages are read. Then the reader stopped, as it is built to do, and the test called that a fault.

That happened on 27 December 2026, beside a change that had nothing to do with it. A red like that costs a repeat and someone's attention.

Now the clock in this one test stands still. The test asks only its own question: does everything arrive? The question what happens when time runs out has its own test right beside it, and that one stays as it is. Nothing changes in the agent itself.
