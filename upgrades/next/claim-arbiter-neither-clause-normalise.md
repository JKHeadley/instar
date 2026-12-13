<!-- bump: patch -->
## What Changed
The completion-claim check asks a model to label each clause of a reply. When the model wrote a malformed detail on a clause it labelled "neither", the whole verdict was thrown away, even though that detail is never used. On one busy agent this happened on 8 to 15 percent of turns each day, which kept the check from ever leaving observe-only. Such a detail is now read as the same default an omitted clause gets. Clauses that claim or promise an action are still checked strictly.

## What to Tell Your User
Nothing changes in what you see. A background check that watches whether replies claim finished work was throwing away many of its own verdicts over a harmless formatting slip; it now keeps them, so it can measure itself properly.
