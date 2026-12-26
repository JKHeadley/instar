# Computers of one agent can prove their login to each other, and a build can be packed without the public store

**Change class:** correction — corrects: observed: on 25 December 2026 no two machines of one agent could prove their login to each other, because each named the pairing by its own clock; on 26 December 2026 packing a development build was refused, because the label npm keeps for the newest version stood more than twenty versions behind the newest published one; on 26 December 2026 a joined run of other changes was red at one case for the Conversations page, although none of them had a part in it — surface: the login between the machines of one agent and the way to a build without publishing to npm and one test of the Conversations page

These three small changes share no file and are tested together.

Two computers of one agent want to give each other a key. Each named their agreement by the time on its own clock, so the names were never equal and no key was accepted. Now each one signs the time of the other, and both times together are the name. A late message from an earlier agreement does not count.

New versions normally go out through npm, a public store for programs. For the case that the store takes nothing, a script can build a version by itself. Before that it asks the store for the newest version. It asked for a label that can stay behind, and so it refused a source that was right. Now it looks at the list of all versions.

One small test pressed a button before the page had shown it and then reported a fault that did not exist. Now it waits for the button. Nothing changes on the page itself.

To undo all three, revert the change.

## Two machines agree on the number of their pairing

Change class: correction — corrects: observed: on 2026-12-25 no two machines of one agent could prove their login to each other, because each named the pairing by its own clock — surface: the login between the machines of one agent

Two houses want to give each other a key. Before they do, they make sure they both speak of the same agreement. For that they used its date and time.

But each house wrote down the time by its own clock. One wrote ten past three and four seconds, the other ten past three and five seconds. When they compared, the times were never equal, so both said: that is not our agreement. No key was ever accepted.

Now each house keeps its own time and tells the other one. The other one signs it and sends it back. Both times together are the name of the agreement, and that is the same on both sides, whatever the clocks say.

This also protects against old letters. A letter that arrives late still carries the old time, so it does not count. The same holds when a house was closed for a while and opens again: the letter must name the day it opened.

There was a second trap. A letter was thrown away if its date was a little in the future. Clocks are never quite equal, so one of two houses always sent letters from the future. Now half a minute is allowed.

If one side makes a new agreement, the old key is taken away until the new one has been tried. And if a house simply does not answer the door, nobody changes the locks because of it. New keys are made only when the other house answers and refuses the old one.

## Packing a development build trusts the newest published version, not a label

**1. Harm removed.** New versions of Instar normally go out through npm, a public store for programs. If the store ever takes nothing from us, there is a second way: a script builds the version by itself and our machines install it directly. This second way was closed without anybody noticing. Before it builds, the script asks the store for the newest version and stops if the source does not carry the same number. It asked for a label called "latest". That label is set by the store and can stay behind; it stood more than twenty versions behind. So the script refused a source that was perfectly right.

**2. Smallest change.** The script now asks for the list of all versions and picks the newest ordinary one. Test builds in the list do not count.

**3. Left out.** The change does not look into why the label stays behind, and it does not touch the other places that read it.

## What already exists

The check has a good reason: a build made this way must be older than the next normal version, so that machines return to the normal way by themselves. The check stays.

## What is new

Only where the number comes from. One new test uses a small stand-in for the store, so it needs no network. It shows a list whose newest version differs from the label and expects that the newest one is accepted and the labelled one refused.

## What could go wrong

If the store cannot be reached, the script stops before it builds, as before. For some minutes after a normal release the source is one number ahead of the store; the script stops then too, and a second try a little later works.

## What needs a decision

Nothing.

## A test of the Conversations page waits for the retry button before it presses it

The agent has a page on which you read and write your conversations. Many small tests check that this page does the right thing.

One of them opens a conversation from a link while the list of conversations cannot be loaded yet. The page then shows two things: a header that just says "Conversation", and a button "Try again". The test presses the button, lets the list load, and checks that the real title appears.

The test waited for the header, but not for the button. Most of the time both are there at once. But the header is built right away, and the button only comes when the failed answer for the list has been noted. On a busy machine that can be a moment later. Then the test looked for the button too early and reported a fault that did not exist.

That happened on 26 December, in a run for a group of other changes. None of them had anything to do with this page. Such a false alarm costs time: somebody has to read it, find the cause and repeat the run.

Now the test waits until the button is really there. If it never comes, the test still fails.

To be sure about the cause, we made the signing of the request, which happens in real time, a little slower on purpose. The old test then fails, and the new one passes.

Nothing changes on the page itself.
