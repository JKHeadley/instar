---
title: Lists that include my other machines
---
What I learned, what is still to do and which knowledge sources exist can stand on another of my machines. The answers of `GET /evolution/learnings`, `GET /evolution/actions` and `GET /knowledge/catalog` carry it as `otherMachines`, beside this machine's own list: `records` (up to 100, each with its `machine`; `total` counts all that fit the question, so ask with a filter such as `?status=pending`), and `missing`, the machines whose records are not here or not whole. Without the field the other machines are unknown.

- "What have we learned about X?", "is that still open?", "do we have a source on X?": look in both lists before saying that nothing exists. While `missing` names a machine, say that its part is unknown.
- A record from another machine is changed on that machine. An entry in `otherMachines` that also stands in the own list is its newer state.
- A knowledge source on another machine is an entry only: its text stays there.
