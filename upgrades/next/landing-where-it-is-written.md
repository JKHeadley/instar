<!-- bump: patch -->
# Reading about a merge is no longer refused as a merge

## What Changed

The command guard checks that nobody merges a pull request whose tests have not passed. It used to refuse any command that named `gh` beside a shell substitution or beside the word merge, unless it matched a list of harmless forms. Now the check starts only where a merge is written: the merge command itself, an action that is filled in while the command runs, a text that a shell is told to run and that cannot be read, or a merge through the GitHub interface. From there on it is as strict as before. Beside a substitution, this check no longer refuses reads, notes, comments and labels, creating, editing or closing a pull request, and starting a test run again or cancelling it. Other writes, such as a new release, a secret or a branch rule, are treated as before. Several ways to write a merge that the check did not see are refused now.

## What to Tell Your User

Nothing to do. I am stopped by mistake less often when I look something up or write a note. The protection against merging a change whose tests have not passed is the same, and it now sees more ways to write a merge.

## Summary of New Capabilities

None. This is a correction.

## Evidence

15 refusals under this rule in the first two hours after its last correction, on 26 December: 14 harmless by the answers of the sessions, one unexplained. Their shapes are test cases now, with invented words. Of the 305 earlier cases 251 are unchanged and 54 turned from refused to allowed; none of the 54 is a merge. 175 cases are new.
