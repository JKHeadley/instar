# Four background checks ask the right thing or do less work

**Change class:** correction — corrects: observed: in December 2026 no graded practice run had a single passage of the conversation in its quiz, and more than half of the runs ended before any answer; and on 29 December 2026 the search for Node made Homebrew download its package index, 4.6 MB in three seconds, on a computer where it had never installed Node; and in December 2026 a program that only takes pictures of an invented page was refused as a purchase, because the page loads two files of its own; and several monitors started a separate program to read each session, even when the sessions were idle — surface: the share of lost answers of the practice runs, on the context page of the dashboard and in the answer of its route, and people setting up an agent on a computer with Homebrew, and the check that reads a browser command before an agent runs it, and session monitoring

These four small changes share no file and are tested together.

Before your agent may shorten its own long conversations, it practices and is quizzed on what it still knows. The quiz now asks about the conversation itself, also about things the agent did not note down. If the conversation cannot be read, the run is shown as not measured. Earlier runs do not count any more.

Setting up an agent no longer starts Homebrew only to find Node. This avoids a download that could delay the setup. The agent still checks whether the chosen Node can run what it needs.

Your agent has to ask you before it spends money, and a check stops commands that look like a purchase. It also stopped a harmless program that only took pictures of an invented page. Now this one kind of program may run. Everything unclear is still stopped, and real purchases need your yes.

Several checks used to ask for the same screen separately. They can now share one recent view. If that view suggests that a session needs help, the monitor looks again directly before it acts.

To undo all four, revert the change.

## The quiz after a practice shortening asks about the conversation itself

Before an agent is allowed to shorten its own long conversation, it practices. A copy of the agent gets only the short summary and then a quiz about the long conversation. The share of wrong answers shows how much would have been lost.

The quiz had a hole. The person writing the questions was sent to a library to fetch the pages of the conversation. But the library gets the pages only after a real shortening. So the writer came back with empty hands and asked about the short summary itself. A copy that has just read the summary can answer that easily. The result looked good and said nothing.

Now the writer reads the conversation where it is written down as it happens. Only the part counts that the agent still has in its head: what came after the last shortening. The practice itself stays out, so it cannot give away the answers.

The agent also writes a note about what is finished. A second writer gets other passages and does not see the note. So its questions do not simply repeat the note. Their result is shown on its own line, so many easy answers cannot hide it.

If no passage can be read, the run says "not measured". Earlier runs are not counted any more, because their quiz asked for something else.

Passwords and keys of the known kinds are taken out before any model sees a passage.

To undo the change, revert it.

## Setup finds Node without starting Homebrew

Agent setup can find Node without starting Homebrew. This avoids a download that could delay setup even if you installed Node another way.

Setup still checks the Node running the installer, the directories on your search path and the usual system locations. It also checks the Node link that Homebrew updates when you upgrade Node. If you use a custom Homebrew location, setup checks the absolute directory in HOMEBREW_PREFIX before the standard Homebrew locations.

If Homebrew is in a custom location and HOMEBREW_PREFIX is unset, setup no longer asks Homebrew where it lives. Node can still be found through PATH when its bin directory is there. The existing compatibility checks still choose which Node binary the agent can use.

To undo the change, revert it.

## Pictures of an invented page are not taken for a purchase

A child may not buy anything without asking. A helper at the door reads the shopping list and stops everybody who has the word "buy" on it.

One day a child only wants to take a photo of a toy shop made of cardboard. The word "buy" is painted on it, but nothing in it can be bought. The helper already knows this: a cardboard shop is allowed. But this cardboard shop had two drawers, and the helper did not know drawers. So the child was sent back, although nothing could be bought there.

Now the helper knows exactly these two drawers. The child also has to show on the list that every door of the cardboard shop leads back into the room, and that no door leads out to the street. If one door is missing on the list, or if anything is unclear, the helper still says no.

The helper also writes down with one word why he said no. Until now he only wrote "no", and everybody had to guess.

The helper only reads the list. He cannot see whether the child really stays in the room. That is why real shops, real addresses and purses stay forbidden, as before.

To undo the change, revert it.

## Routine screen checks are shared across running sessions

Several checks used to ask for the same screen separately. They can now share a recent view. If the screen suggests a session needs help, the monitor checks again before acting. If that view is missing or too old, it asks the session directly.

Imagine a conversation that just started working again after a pause. An earlier view of its screen might still show a warning about a usage limit. The monitor reads the screen directly before it reports that the warning is still there. This matters because a confirmed warning can lead to a restart. If the monitor cannot read the screen, that alone does not mean the conversation ended.

In a trial with 58 sleeping sessions, the server started the program that reads the screens roughly six to seven times a second, down from about 22. The two runs differed by more than ten percent. Real conversations can need more checks, especially when someone is typing or the computer is busy. You do not need to change any settings.

To undo the change, revert it.
