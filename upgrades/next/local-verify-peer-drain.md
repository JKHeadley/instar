## What Changed

A test machine can now be drained: its owner tells it to take no new
verification work while the run it already holds finishes and reports as
usual. The drain is kept on the machine itself, survives a restart, ends at
a set time (at most 7 days) or when lifted, and every coordinator respects
it whatever version it runs.

## What to Tell Your User

When one of your machines needs to be kept free for a while, I can now mark
it as draining: it finishes what it is doing and takes nothing new until the
window ends or I lift it. No work is cut off half way.

## Summary of New Capabilities

`POST /local-verify/peer-drain` (minutes or until, reason, requestedBy; or
lift) and `GET /local-verify/peer-drain`, loopback or Bearer only, refused
through the tunnel. The answer says whether the machine still holds a run
and whether the window is open. `peer-status` shows `slotBusy` and a
`draining` field while drained.
