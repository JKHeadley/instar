<!-- bump: patch -->

## What Changed

The server now writes every request's start and finish to a small fixed-size file in the agent's state folder (`state/route-starts.log`). Each line has the route as the server's own route template (for example `/sessions/:name/output`; a path no route serves is written as `:unknown`, and nothing from the address itself is kept), the time, and the status. It can be read without the server, even while the server is stuck, and the previous run's file is kept beside it after a restart. Before this, the only record of which requests a stuck server was handling lived in memory and was lost when the server restarted. Writing happens in the background: requests never wait on the disk, at most two writes are outstanding, and a stuck disk is reported once. If a write ever fails, the record switches itself off and reports it once; requests are never affected. To turn it off, set `monitoring.routeStartRecord` to `false`.

## What to Tell Your User

Nothing to do. If one of your machines ever stops answering, I can now tell which request it was working on when it got stuck, even after it restarts.

## Summary of New Capabilities

- Route-start record: the last 512 request starts and finishes in `state/route-starts.log` (and the previous run's in `.prev`), readable from outside a stuck server.

## Evidence

On 7 Dec 2026 the M5 and the Laptop stalled, and each restart erased the in-memory request trace, so the route that began each stall was never named. A new end-to-end test boots the server on its production path and reads a real request's start and finish from the file alone. Unit tests cover the fixed size, the wrap, the `.prev` copy and the switch-off on a failed write.
