# The search for who said something shows word matches instead of nothing

## What Changed

When the ranking model says that no message supports the claim, the search shows the three best word matches and calls them that. It says "Nothing found" only when no message shares a word. A model that is late no longer uses up the whole answer.

## What to Tell Your User

When you ask me who said something, I no longer say that nothing was found while messages with those words exist. You see them, clearly marked as word matches and not as proof.

## Summary of New Capabilities

None. The search that exists gives a more useful and a more even answer.

## Evidence

None before the installation. After it, two questions are asked ten times each, one of them the question that was answered both ways. Counted are: the right message shown, the time to the answer, and how often a ranking was not available. Through the real server: a question with an empty ranking shows the message that shares its words, marked as a word match. In the smaller tests: no shared word still gives "Nothing found"; a model that never answers gives the word matches with the two warnings; a slow ranking may use the time that the first question left over.
