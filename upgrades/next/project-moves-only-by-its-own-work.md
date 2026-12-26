# A project moves only by its own work, and an owner can say which projects are started again

## What Changed

Only pull requests merged from a branch linked to the project count as its progress; a repository linked without a branch says nothing about the project. A pull request named in the done list still counts. When a check finds nothing new, Moving becomes Quiet since a day and later Stalled since a day, by the same limits as before. The day is that of the last message in the project's conversation where that is known. The optional setting `chiefOfStaff.restartProjects` names the conversations whose work the loop may start again by itself.

## What to Tell Your User

The Work page now says honestly when a project is quiet or stalled, and since which day. If you want only some of your projects to be started again automatically, tell your agent which ones. Without such a list everything goes on as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Tried on the real records of 26 December 2026 without writing anything: no project that is stalled changes its state, and two that read Quiet since yesterday name their true day. Tests with invented projects: a repository without a branch gives no progress; an own merge is found among sixty others; an unreadable answer stays unknown; a pull request named in the done list still counts. Moving without new evidence becomes Quiet and then Stalled. Projects that wait for a reason, that agents are measuring, or that an older loop reports keep their words. With a list, a stalled, drifting or wrongly finished project outside it is checked and shown, nothing is started and nobody is asked, also on the second check. An owner who resumes or reopens a project needs no entry.
