# Late answers are told by every agent, and a lost sign-in is seen in any wording

**Change class:** correction — corrects: observed: on 25 October 2026 the program wrote "Not logged in" instead of the known "Login expired", a wording the fixed list did not have; read in the code on 26 December 2026, only development agents say so when a message stays unanswered, and between 5 and 22 December 2026 the second judge gave no answer 34 times because its whole engine was down; on 26 December 2026 the phone pages for jobs and promises held their own equal copy of the owner check and the text cleaner of the pages for accounts and machines — surface: sessions that stand still at a sign-in message and the note a waiting person gets in the conversation and the pages for jobs, promises, accounts and machines on the phone, which show the same as before

These three small changes are tested together.

When a sign-in runs out, your agent sees it now also if the message about it is worded in a new way. It tests the saved sign-in first and acts only if that is really refused. Then a stuck conversation goes to the repair instead of standing still for hours.

When an answer is late because a session stopped, a sign-in ran out or a limit is reached, your agent now says so in the same conversation. Until now only development agents did. It only tells. If you had switched these notes off, they stay off.

Behind the phone pages for jobs, promises, accounts and machines one rule now decides who may read, instead of two equal copies. The pages show the same as before, to the same people.

To undo all three, revert the change.

## A session that needs a new sign-in is recognised in any wording

Your agent works in sessions. Each session needs a valid sign-in. When the sign-in runs out, the session shows a short message and then stands still.

In October two such sessions stood still for eight hours each. They held the only places for scheduled jobs, so nothing scheduled ran on that machine for a whole day. After that the agent learned the message: it looks for a few fixed phrases.

A week later the message had other words. The list did not know them, and a new phrase was added by hand. That is the weak point of a list. It only knows yesterday's words.

Now the agent also understands the meaning. If a session has stood still for a minute and the last thing on it is a short message that no phrase fits, a small judge reads that one line, once. It answers one question: does the program say that its sign-in no longer works?

A yes alone changes nothing. The agent then tests the saved sign-in with one real call. Only when that is refused does it act, and right before it acts it looks again. Has somebody signed in anew? Has the screen moved? Is something running? Then it leaves the session alone.

If the sign-in is really dead, the usual steps follow. A stuck job makes room, and a conversation goes to the repair.

Some limits remain. If the saved sign-in works and only the session holds an old one, the agent does nothing, because it cannot tell that from a healthy conversation. At most 200 lines a day are judged. Before a line is judged, known patterns of secrets, addresses and names are covered; a name that fits no pattern stays.

To undo the change, revert it.

## Every agent tells you when an answer is late

You write to your agent and nothing comes back. Is it still working? Has it stopped? Has its sign-in run out? Without a word from it you cannot know.

Instar can already tell you. When an answer is late, it looks at the session, asks a second opinion what is wrong, and writes one plain note into the same conversation. Until now only development agents did this. Everybody else's agent stayed silent. A decision about that was planned for the middle of December and was not taken.

Now every agent tells you. You do not have to switch anything on. If you had switched it off, it stays off.

It only tells. It does not move your conversation to another account or another engine. That stays off until it has been measured on its own.

Some agents have a single account. Then there is nobody else who could judge why an answer is late, and Instar does not guess. If the session is running, you get one sentence, ten minutes after your message: "I haven't answered your last message yet. The session is still running." If the session has stopped, you are told that.

The second opinion also became more robust. If the first engine that is asked gives no answer, another one is asked in the same time as before. It uses only what your agent already has, never a paid key as a way out.

Were the notes right so far? On one agent we counted ten wrong ones, all before 5 December, and none since. That is a small count. So we count again after 30 more notes or two weeks. If more than one in twenty is wrong, the notes go off again for everybody else with the next release.

One limit of that count should be said openly: it covers only the agents the maintainers run themselves. Nobody reads the notes of your agent.

To undo the change, revert it.

## The phone pages use one check of who may read

Some pages on the phone show only the owner how the agent is doing: its jobs, its promises, its accounts and its machines. Two small pieces of code guard them. One decides who may read. The other cleans free text, so that no password can slip through, and shortens it.

Both pieces existed twice, because two groups of pages were built at the same time by different people. Each copied them to stay out of the way of the other. Both groups were finished long ago.

Two copies of a rule about who may read are a risk for the future: a correction could reach one and miss the other. Today they are exactly the same.

Now there is one copy, and both groups use it. Who may read, who is refused, how text is cleaned and how long it may be have not changed. Anything else in the program that used the functions under their old address still finds them there.

To undo the change, revert it.
