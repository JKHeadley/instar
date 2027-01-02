# A card whose next update is promised no longer says that the agent went quiet

## What Changed

A work card whose next update is promised for a later day now names that day instead of saying that the agent went quiet. A card that is really silent says since when nothing was written, on the card and in the chat. A new note clears the quiet mark.

## What to Tell Your User

If your agent promised its next update for a later day, the card now says so: "Next update promised for January 14." If nothing was written and no day is ahead, it says since when. You do not need to press anything.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On the code before the change seven planned cases fail on their assertions: the promised day on a silent card, one lookup for the whole board, the exact moment the day arrives, an earlier mark that a new day hides, a newer note that clears it, the dated sentences, and a promise that arrives just before the mark. All seven pass with the change. The cases use invented cards, promises and a second computer with its own clock. One of them writes a note on the other computer before the mark was made and delivers it afterwards: the mark stays. A control case passes on both versions: a note never clears a mark that stands for a failure or for an uncertain delivery.
