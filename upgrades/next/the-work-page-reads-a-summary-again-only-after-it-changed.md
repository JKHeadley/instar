# The Work page reads a summary again only after it has changed

## What Changed

The Work page reads a summary from disk again only after it has changed.

## What to Tell Your User

The Work page no longer reads summaries from disk again when they have not changed. What it shows stays the same.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The record of slow calls shows the server standing still at looks at the Work page, and the calls named there are the opening of single summaries and the listing of their folders. Without the change three new cases fail. The second look lists the folder and opens every file again. Two looks at the list of projects read the same summary twice instead of once. The third asks two questions in one turn, and that function does not exist without the change. With the change a second look opens no file and lists no folder. A summary that is changed in place, new, torn or removed shows at the next look, and a caller who changes the returned copy changes nothing for the others.
