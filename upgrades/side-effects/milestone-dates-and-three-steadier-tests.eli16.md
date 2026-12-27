# An opened project shows target and forecast of its milestones, and three tests no longer fail by chance

**Change class:** capability — ladder: not applicable: an opened project shows the target and the forecast of its milestones, reading only, no rollout switch

These three small changes share no file and are tested together.

Your agent writes down for each step of a project when it should be done and when it now expects it. You never saw these dates. Now they stand side by side when you open the project. One tap shows the sentence the agent wrote about it.

A test approved a play phone and asked at once. When both happened in the same thousandth of a second, the test failed by chance. Now it enters the phone by name.

Two tests of dashboard pages failed by chance on a slow machine. One wrote a message before the list of conversations had arrived. Now it waits for the list.

To undo all three, revert the change.

## An opened project shows target and forecast of its milestones

A child builds a tree house with a helper. On the wall hangs a list: the floor, the ladder, the roof. Beside each thing stands a day: "The roof should be ready on Tuesday."

The helper works every day and thinks: "It will be Thursday, because the wood is wet." The helper even writes that down, in a book in the shed. But the child never sees the book. So the child asks every evening: "Will the roof be ready on Tuesday?"

This change puts both days on the wall, side by side. "Should be ready: Tuesday. I think: Thursday." If the child wants to know why, one touch on "Thursday" shows the helper’s whole sentence about the wet wood.

Sometimes the helper only writes "soon". Then the wall does not invent a day. It says: "No date recorded", and one touch shows the word "soon".

The book holds the helper’s own thoughts, so the wall shows them only to the child who lives there. A visitor sees how many things are still to do, and nothing more.

To undo the change, revert it.

## The approval test keeps its phone by name, not by date

The owner can approve certain steps on the phone. The agent has to know which phones may do that. When the version with this rule started for the first time, it kept every phone that had been approved before that moment.

One of our tests plays this through. It approves a made-up phone and then sends the first request at once. Normally at least one millisecond lies between the two. On 27 December both fell into the same millisecond. Then the phone was not "before" the first request, and the agent refused it. The rule worked as written, but the test reported a fault, in a run for another change.

The other tests of this kind use a small helper that enters the phone by name. This test was the only one that left it to the clock. Now it uses the same helper. We made the clock stand still on purpose: without the repair the test fails every time, with it it passes.

Could this happen to a real person? Only if a phone were approved in exactly the millisecond in which that version started for the first time. We tried that with the real code. The phone is left out, and it gets its right back with the code that the owner receives in the private chat, as every new phone does. So the agent itself does not change.

## Two tests of dashboard pages no longer depend on the speed of the machine

The dashboard has a page for conversations and a page for passwords. Tests open these pages in a small model of a browser, press buttons and read what stands there.

Two of these tests worked only when the machine was fast enough.

The first one writes into a conversation that lives on another machine. The page learns from its list of conversations which machine that is. The test pressed "send" without waiting for the list. When the list came a little later, the page could not know the machine yet and answered with another sentence. The test then reported a fault. It happened three times on hosted machines. Now the test waits for the list, as the test next to it already does.

We also asked whether a person could be hurt by the same thing, and tried it with the real page and a list that comes two seconds late. The message is sent once and accepted. The list that the real server sends never holds a Slack conversation of another machine, so the situation of this test cannot come from it.

The second test reads the words "11 min left". It had 30 seconds to spare on the real clock. On a very busy machine that was not enough, and the page rightly said "10 min left". Now the date stands still in that test.

The pages themselves do not change.
