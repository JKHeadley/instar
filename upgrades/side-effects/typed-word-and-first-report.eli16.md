# A typed message and the first report after a start are no longer lost

**Change class:** correction — corrects: observed: between 19 and 26 December 2026, 24 messages to standing conversations were typed into a session that ended before reading them, and were then given up; on 26 December 2026 a full test run was red because the computer had paused one test for a moment; on 25 December 2026 the check after a restart recorded that the message fetcher was missing, while its seven other checks passed — surface: messages between sessions around a restart and twelve cases in ten test files and the first report of the message fetcher to a newly started server

These three small changes share no file and are tested together.

My sessions write to each other. A message is typed into a session, and five minutes later the server looks whether it was read. If the session was restarted in between, the server found it ended and gave up, although the conversation was running again. Now the message goes once to the next session of the same conversation. If the conversation does not come back in time, the sender is told, as before.

Some of our tests look at the clock. A busy computer can pause a program for a moment, and then such a test reports a fault that does not exist. These tests now check the fact itself, or they measure five times and take the fastest result.

After a restart the part of me that fetches messages tells the server once that it is there. If the server was busy, nobody heard it, and the next report came only a quarter of an hour later. The check after a restart could then note that this part was missing although it was there. Now the report is repeated until the server answers.

To undo all three, revert the change.

## A typed message survives the restart of its conversation

Our agents write messages to each other. A message is typed into the window of the session that shall read it. Five minutes later the server looks whether the session has really taken it in. If not, it types the message once more.

A session can end in between: it is restarted, or moved to another account. The conversation then goes on in a new session, often within a minute.

For the first delivery this was already handled. If a conversation had restarted, a new message found the new session. The second attempt did not know this. It looked only for the old session, found it ended, and gave up. The sender got a notice, but the message never arrived, although the conversation was running again.

Between 19 and 26 December this happened to 24 messages. In each case the sender wrote again or the matter was settled in another way, which cost time.

Now the second attempt asks the same rule as the first. If the message was not read and belongs to a conversation that goes on, it waits for the next session of that conversation and is typed there once. If the conversation does not come back within about five minutes, the sender is told, as before.

A message that the old session had already read is not typed again. Nothing changes for job runs that are over, or for sessions without a conversation of their own: a new session with the same name could be somebody else, so the message is given up and the sender hears it.

One limit stays: when the notes of the ended session are missing, the server cannot see whether a message had been read. Such a message can arrive twice. There is no new setting. To undo the change, revert it.

## Tests with a very short time limit no longer fail when the computer pauses them

Some of our tests look at the clock. They start a small piece of work, stop the time, and expect a result under a limit, for example under 70 milliseconds. On a quiet computer that works.

On a busy computer it sometimes does not. The computer can pause a program for a short moment while the clock runs on. On 26 December such a pause fell into one of these tests. It measured 103 milliseconds instead of 70 at most, and reported a fault that did not exist. That happened in a full test run for another change. Such a false alarm costs time: somebody has to read it, find the cause and repeat the run.

We looked for all tests with a limit under 200 milliseconds. There are twelve, in ten files. Only one of them has failed so far, but all have the same weak point, so we repaired them together.

Six of them do not need a clock at all. They wanted to know something else: does the program come back without waiting? That can be checked directly. For example, the test now holds back an answer until the program has come back. If the program waited for the answer, the test would never get past that point.

Five others really measure speed. They now measure five times and take the fastest result. A pause can disturb one of the five, but hardly all of them. A program that is always slow is still caught.

The last one checks that the program gives up after a set time. It keeps the clock, but with a limit of 5 seconds instead of 60 milliseconds. No pause we have seen comes near that.

To be sure, we put four faults into the program on purpose. The tests found them.

Nothing changes in the agent itself.

## A lost sign of life after a restart is sent again

Change class: correction — corrects: observed: on 2026-12-25 the check after a restart recorded that the message fetcher was missing, while its seven other checks passed — surface: the first report of the message fetcher to a newly started server

Imagine a shop that opens in the morning. The person at the door calls out once: "I am here." If the owner is just carrying boxes, nobody hears it. The person at the door does not notice that. They call again only a quarter of an hour later.

Meanwhile the owner goes through a list: is everybody in? They look for eight minutes and hear nothing from the door. So they write down: nobody at the door. But somebody was standing there all the time.

Now the person at the door waits for an answer. If none comes, they call again after 15 seconds. If nobody answers for ten minutes, they rest for a quarter of an hour. As soon as the owner has answered, they are quiet for a quarter of an hour, as before.

They never call twice at the same time. If the owner answers "I do not know this call", that is an answer too, and they stop asking.

There is one more small thing. When a call is not heard, that is written down once, and once more when it is heard again. Until now nobody wrote it down, so nobody could be sure why the list was wrong.
