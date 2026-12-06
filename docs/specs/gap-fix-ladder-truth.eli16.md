# The feature ladder tells the truth about gap fixes (plain-English overview)

## What this is

Instar keeps a list of every feature that is not fully switched on yet, called the maturation ladder. For each feature it shows how far it has got (off, practice, on for the development agent, on for everyone) and whether there is evidence that it works. Reviews read that list to decide what to switch on next.

On 5 December the Gap Fixes Go Live session checked the list against the code and the live Studio machine and found it wrong in three ways. Because the reviews trust the list, each mistake hides work that should have happened. This change fixes those three mistakes.

## What is wrong today, and what changes

**1. Features look switched on when they are off.** When a setting is left blank, the list assumes the development agent (Echo, the agent that tries new features first) runs it. For features on the official "development agent runs it" list, that is true. For others, the code itself treats a blank setting as off, so the list shows them running when nothing runs them. Eight were confirmed, and about forty more were never checked. The fix: every list entry outside that official list must say what a blank setting means (off, on, or "development agent runs it"), taken from the code, and a test fails if one does not say. Two more tests catch the code and the list drifting apart later.

**2. A feature that is switched on but never shows any sign of running raises nothing.** 73 features were in that state on 6 December. The list says "no data" and stops there. The fix: once a feature has been switched on for longer than its own evidence window (the number of days in which a run would have to show up) and still shows nothing, the list marks it silent and says which kind: it never ran, or it ran and then went quiet (with the date of the last run). It records a question for whoever reviews it, worded by what is known: "build the thing that records its runs" when nothing records them yet, or "find out why it has not run". The question can be sent to the Gap Fixes Go Live session (the session whose job is getting built fixes switched on and keeping them on) instead of the general review. It is a written record, not a message to a person, and it never switches anything. Features in practice mode are included: a fix whose practice runs record nothing is exactly the kind that gets forgotten.

**3. Twelve fixes are missing from the list entirely.** Their off or practice setting is written directly into the code rather than into the shared defaults file, and the list only reads the defaults file, so it never saw them. The fix adds a row for each of the twelve, with the setting shape the code actually reads, and Gap Fixes as the owner. It also adds a check that runs when someone commits code, and again on the pull request: if a new line reads a setting from the configuration in a way that makes it off or practice by default, and nothing on the list covers that setting, the commit is refused, with a one-line way out (name the list entry that covers it, or give a reason it does not need one). Where the check cannot be sure a line is reading a setting at all, it only prints advice instead of refusing, and the people reviewing the change decide. Every way out and every piece of advice is printed so the reviewer sees it. The other 22 hard-coded defaults found on 5 December are new capabilities rather than fixes, and go to the Feature Maturation session through Gap Fixes.

## What already exists

The list, its stages, its evidence reading and its review questions all exist and are unchanged in shape. A check already refuses switched-off features in the shared defaults file that have no list entry; the new check covers the place that one cannot see.

## Safeguards

- Nothing here switches a feature on or off on any machine. The list only reports and asks.
- Review questions are capped at five per pass and never repeated while one is open.
- The new commit check only looks at lines the commit adds, so existing code is not forced to change, and it always offers a written way out that a reviewer can read.
- Undoing it is a plain revert; no stored data changes shape.

## Not in this change

A related oddity (a status reading that looked like the check-in reminder was still in practice after it went live) turned out to be a timing quirk in that reminder's status page, not in the list. It is a separate small change owned by Gap Fixes, due the same Tuesday.

## What a reader needs to decide

Nothing beyond the normal review: this is a correction to a reporting tool, approved by the agent under the standing rule that only constitution and protected-list changes need the owner.
