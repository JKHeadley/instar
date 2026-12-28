# A project that moved into another is one row

## What Changed

A record in the projects registry can carry a link with the `ref` `now-part-of:<project id>`. The Work page then shows one row: that of the project it names, with "<name> is now part of this project", the cards of both conversations and a way to open the earlier one. The earlier project keeps its row while it or one of its cards waits on the person.

## What to Tell Your User

When a project moves into another one, your Work page shows one row instead of a stalled one beside it. The earlier conversation stays one tap away.

## Summary of New Capabilities

`GET /work/projects`: a row can hold `earlier`, the projects that are now part of it. Set it with `PATCH /initiatives/:id` and a link whose `ref` is `now-part-of:<project id>`.

## Evidence

One new case in the existing test file of the page and one existing end to end case. They cover: one row with the cards of both and the earlier name; the row stays while the project or a card waits on the person, while only the other one is paused, and where the named project is not listed; both paused are one row; and the real server answers the owner with it and other people with an empty list.
