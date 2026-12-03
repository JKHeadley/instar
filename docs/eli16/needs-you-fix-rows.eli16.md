# Fix rows in "Needs you" — plain-English overview

**What this is about.** When the agent's fix worker turns a feedback report into a fix, it opens a pull request on GitHub. If that fix needs the owner's approval, two places in the console say so: the "Needs you" list at the top, and the To do list on the Development page. Both show "A fix is waiting for your approval on GitHub" with a button that opens the fix.

**What went wrong (1): fixes disappeared after a restart.** The button needs the fix's GitHub link. The fix worker only built that link from a repository name it learned during its own periodic run. After every server restart, the name was not known yet, so the link was empty, and both lists quietly dropped the fix. Nothing said "I could not check": the list just looked emptier than it was, which is the one thing a "Needs you" list must never do.

**What changes for that.** Two things. First, the fix worker now reads the repository name straight from the code copy it already works in (the same place it already looks when it has to switch off a merge in a hurry), so the link comes back on the next look instead of after the next run. Second, for the short moment the link is still unknown, both lists now say so honestly: "Needs you" marks the feedback queue as "could not check", and the Development page says "I can't tell whether feedback needs you: the GitHub link of an open fix is not known yet". Any other thing that does need the owner is still shown.

**What went wrong (2): failed fixes were offered for approval.** Every fix is checked by an independent reviewer. When that review fails, the fix worker will close the fix after a grace period and try again from the reviewer's notes. But the lists still said the fix was waiting for the owner's approval, which asked the owner to look at something that was going to be redone.

**What changes for that.** The work queue now marks such a fix as "review failed" (only while the reviewer's "fail" applies to the fix's current version; a new push clears it), and neither list offers it for approval or counts it as waiting. On the Development page its row says "did not pass its review" instead.

**Safeguards.** Nothing here approves, merges or closes anything; it only changes what the lists say. If it turns out wrong, reverting the one change restores the old behaviour, with no stored data to repair.

**What you need to decide.** Nothing.
