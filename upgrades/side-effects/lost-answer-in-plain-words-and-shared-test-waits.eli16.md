# A lost answer is named in plain words, and long test waits stand side by side

**Change class:** correction — corrects: observed: in December 2026 the attention list filled every day with the entry that a reply needs delivery attention, which asked a person to look at something only the agent can repair, and on 27 and 28 December 2026 two of the four slowest test files each sat out the same 65 real seconds — surface: the attention list and the conversation lines about replies that did not arrive, and the full test run

These two small changes share no file and are tested together.

When an answer of the agent did not arrive, the person got an entry in the attention list whose words nobody could understand, and often a newer answer had already arrived. Now there is no entry once a newer answer has arrived. Otherwise it says in plain words which conversation lost an answer and what happens next.

Some of our tests try out what happens after a real minute. Three of them waited that minute, two together and one on its own; now all three share one. Four other tests ask what the program does when somebody never answers. They now give up sooner and check that the program itself had asked for its full time. The program does not change.

To undo both, revert the change.

## A lost reply is told in plain words

Sometimes an answer of the agent does not arrive, because the connection broke or the server restarted at the wrong moment. The agent keeps a record of that, and the session that wrote the answer is told, so it can send it again.

The person got an entry too. It said "A reply needs delivery attention" and named a delivery state. That is a sentence for a mechanic. Nobody could tell which conversation it was about or what to do. Often there was nothing to do, because a newer answer had arrived there long ago.

Now the agent looks first. If a newer answer of ours has arrived in the same conversation, there is no entry, and an open one closes. If not, the entry says it plainly: "An answer in “Roadmap” was lost. It didn't arrive. The session that wrote it knows and sends it again if it's still needed."

When the agent cannot know whether the answer arrived, it says exactly that, and never claims it was lost. An answer that is only slow is no entry for the first half hour.

The entries ask for nothing. What the agent must do about a lost answer, it does itself.

## Long waits in tests stand side by side

Our tests try things out for real. One question is: does a computer keep its place as the one that answers, even after a minute has passed? The only honest way to see that is to let a minute pass. We had three such tests. Two of them already waited side by side, the third sat in another file and waited its own minute. Now all three stand together and share one minute, like three eggs in one pot. Each has its own folder, its own identity and its own storage, so one that breaks cannot spoil another.

Four other tests ask: what does our program do when somebody never answers? For that they play a silent partner, and then the program waits as long as it is allowed to: five seconds for another computer, twenty for a server. The silence is the same after a third of a second as after five. So these tests now give up sooner, and in the same breath they check that the program itself had asked for its full time. If somebody changes that time by mistake, the test turns red.

Nothing about the program changes, and no question is dropped. We also built damage on purpose into the program, once for each of these places, to see that the tests still notice.

What is it good for? Our computers run all tests for every group of changes, dozens of times a day. How much sooner a run ends is something we read in the first real run, and do not promise here.
