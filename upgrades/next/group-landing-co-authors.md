<!-- bump: patch -->
## What Changed

A group landing now keeps the names of the people who wrote the work. The landing step writes its own commit text, and since 4 December 2026 it left out the co-author lines for groups. It now reads them from the group's own commits, as it already does for a single change. For both, the names now stand in the last block of the commit text, because GitHub counts a co-author only there.

Thank you to the three outside contributors whose work landed on 23 December 2026 without their names in the commit:

- wtelias, for the database repair with a version manager's npm (#1605, landed in #5042)
- brianjones-v4n, for the step-back reminder that counts each session's own work (#133, landed in #5043)
- gfrankgva, for the guard against damaged feedback data (#124, landed in #5044)

## What to Tell Your User

When several changes land together, the people who wrote them stay named in the project's history. You do not need to change any settings.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The landed commits of #5042 and #5043 carry no co-author line, although the commits they came from do. Run read-only against the real pull requests #5042, #5043 and #5044, the corrected step returns the author's name for each. Of the older landings with the names at the top of the text, GitHub lists only the landing account as author. New tests show that the name is kept in the last block and that a failed read still lands.
