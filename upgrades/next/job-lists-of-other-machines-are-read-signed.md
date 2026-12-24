# The job lists of other machines are read over the signed mesh

## What Changed

Machines of one agent read the job lists of each other over the signed connection instead of with a token that the other machine refuses.

## What to Tell Your User

If I move to another computer, I can again tell which scheduled jobs are missing there. For some computers I had only an old list.

## Summary of New Capabilities

None. The coverage part of `GET /jobs?scope=pool` is current again. A machine that is too old for this read is shown as `unauthorized` until it updates.

## Evidence

A test lets a machine with another token answer: the list is taken, and no token is sent. The real route's answer still passes its signature check after the answering side has removed its secrets. An older machine keeps its last good list and is named.
