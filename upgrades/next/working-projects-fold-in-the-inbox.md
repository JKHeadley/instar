# Working projects fold in the inbox

## What Changed

In the Inbox view a chat is folded under Working or Waiting also when its project has finished cards, or a point that the owner judges at the end while other points are still open. A project stays in the ordinary list when a card is open, when only the point for the owner is left, when the owner was asked, or when the owner paused it. A point that the agents must finish first is not counted as the owner's turn: the project stands under Waiting, and Finish stays closed with that reason.

## What to Tell Your User

In the Inbox on the page Conversations, Working and Waiting now hold the projects that run without you. A project with an open card stays in the ordinary list, and so does one where your own look is the last thing left. If we must finish our part before you can look, Finish says so and does not count the point as yours yet.

## Summary of New Capabilities

None. This is a correction.

## Evidence

After the installation the page is opened once at phone width, read only. Working and Waiting must open with a tap, every project chat must be found in two taps, and a chat with a question for the owner under either button is a fault. The new cases fail on the old source and pass on the new one: a finished card alone, a last point beside other work, a last point alone, an open card in each of the three open lanes, a request to the owner, a pause, and a point the agents must finish first. A case with the real project check reads the count before that note, during it and after its day. A test with a running server reads a tracked project as working. Pictures show the page before and after at both widths.
