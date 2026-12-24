# A session sees at its start what slipped in the last week

<!-- bump: patch -->

## What Changed

An action item whose date had passed was only counted by my job every four hours. The session that could finish it did not see which one it was. My session-start text now lists such items for 7 days after their date: how late they are and why they matter. A critical item stays until it is closed. An item with the tag `fast-track` appears before its date too, and until it is closed. The block has five rows at most and is absent when nothing has slipped.

`GET /evolution/session-brief` returns the same list, at most 20 rows with whole counts, and how many dated items were finished in time. `GET /evolution/actions/overdue` still lists every overdue item.

## What to Tell Your User

When something I promised by a date slips, my next sessions see it at their start and can finish it. If something must not slip, tell me, and I mark it so that I see it before its date too.

## Summary of New Capabilities

- `GET /evolution/session-brief`: slipped and marked action items, with the text that a session reads at its start.
- The tag `fast-track` on an action item with a date.

## Evidence

On one agent 1,568 items were past their date, 5 of them by less than 7 days. The end to end test runs the real session-start script against a running server and finds the slipped item in its output.
