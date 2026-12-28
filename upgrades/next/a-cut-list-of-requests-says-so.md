# A cut list of requests says so

## What Changed

A list of requests that is cut now carries `notShown`, the number of entries that follow, and `next`, the question that gives them. The route accepts `offset`. A list that fits answers as before.

## What to Tell Your User

When a long list of requests is split across pages, your agent can now see how many remain and ask for the next page.

## Summary of New Capabilities

`GET /intent/requests` accepts `offset`; a cut answer carries `notShown` and `next`.

## Evidence

One new case in the existing test file of these routes, through the real route. It reads a list longer than the limit, follows the question in the answer and finds every entry once. It also covers the usual portion, a filter that stays in the next question, a last portion without the new fields, and refused starting positions.
