# The Notifications page leads with what is for you

## What Changed

The Notifications page shows first what is meant for you. What the agent's own watch programs report to the agent stands below in one closed section, "The agent’s own reports", with its number. One tap opens it.

## What to Tell Your User

Your Notifications page is shorter now. The routine reports of my own programs are folded at the bottom, with their number, and open with one tap. Nothing was deleted. A notice that asks you for something always stays on top.

## Summary of New Capabilities

The list of quiet notices can be asked for the reports of the agent itself alone: GET /notifications/quiet?category=own-reports. Without a category it leaves them out and gives their number as ownReports.

## Evidence

The rule was tried on a saved list of real unread notices before the change: most of them are such reports and fold, and every notice that does not fit a known report as a whole stayed on top. New cases check that a whole known report folds, that the same report followed by an instruction stays on top, that a request never shares a row with a report, and that the page opens, counts and marks the reports.
