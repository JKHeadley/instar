# The Costs page reads its long idle list only when somebody opens it

## What Changed

The Costs page of the dashboard no longer loads the list "Idle for 30 min or more" in the background. It is read when you open it.

## What to Tell Your User

Open "Idle for 30 min or more" to see the list; its number appears then, not before. To read it anew, close and open it.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, moved by real clicks, its refresh by the clock of the browser, made-up data, requests counted. Before: one request when the page opened and one more at each refresh, with the list closed or open. After: none until the list is opened, then one for each opening, none at a refresh. Ten cases run the shipped console with its own controls and its own refresh. Nine fail without the change: no request while the list is closed; one per opening and none at a refresh; a refresh while the answer is on its way; closing and opening again; a failure with Retry; an empty list; a late answer to a closed list; leaving the page; signing out. One passes before and after: five rows, then the rest, the names, and the details of a row.
