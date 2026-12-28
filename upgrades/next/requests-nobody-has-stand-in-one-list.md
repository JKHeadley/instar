# Requests nobody has stand in one list

## What Changed

Requests of the owner that belong to a project without a running session now stand in one list. The coordinating agent gets it once a day, the longest wait first. A request without a project now gets the project of the conversation it was asked in, when exactly one project names that conversation.

## What to Tell Your User

When nobody is working on something you asked for, I now see it in one list and can give it to somebody.

## Summary of New Capabilities

`GET /intent/requests?waiting=1`: the requests nobody has, with the days they have waited.

## Evidence

Ten cases run the whole review: one line per request, the longest wait first, late after three days; the same request twice is one line; a session that is off during one review lists nothing; a session that starts later does not end the wait, an open commitment does, until it ends; a pause by the owner does; a request asked elsewhere belongs to the session in its project's conversation; one asked in the coordinating agent's chat is that agent's only when its project is; a project that got a new key is found again; a review that cannot read the projects changes nothing. Three cases cover the project of a request: one record that names its chat gives it, two give none, the coordinating agent's chat gives none, and a choice already made stays. One case checks where such a pause is read, one the route with its order and its readers, and one the running server.
