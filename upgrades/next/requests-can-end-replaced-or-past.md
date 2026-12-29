# Requests can end as replaced or past

## What Changed

A request of the owner can end in two more ways that are not "finished": a later message of theirs replaced it, or its moment has passed. A reader who did not do the work writes the entry into the file of checked proofs. Such requests have a state and a number of their own.

## What to Tell Your User

When something you asked for was replaced by a later wish of yours, or its moment has passed, I no longer call it finished. You see it on that day, and one word from you opens it again.

## Summary of New Capabilities

The checked proofs take the verdicts `replaced` and `moment-passed`; `GET /intent/requests` gives the state `over`.

## Evidence

Two cases run the whole review. For a replaced request nine wrong entries leave it open: a message before it, the request itself, another person, an unknown number, a malformed one, no number, another conversation, none at all, and a reader who did the work. The right one ends it, it has its own number, and it stands in the summary on that day only; a later word opens it. For a request whose moment has passed six wrong entries leave it open, the right one ends it, and it is open again without the entry.
