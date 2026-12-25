# Copy on an unsent message says whether it worked

## What Changed

If you press Copy on a message that could not be confirmed as sent, the Sessions page now says "Copied." once the text really is on the clipboard. If the browser does not allow copying, the page selects the text and says that you need to copy it by hand.

## What to Tell Your User

On the Sessions page, Copy on an unsent message now tells you whether it worked. The message stays there either way.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In a preview of the shipped page on 25 December 2026, a refused and a missing clipboard both left the page unchanged after Copy; with the change both show the sentence and select the text. Three new cases run the shipped page: a clipboard that refuses, one that is missing, and one that answers late. All three are planned to fail without the change.
