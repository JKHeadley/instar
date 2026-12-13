<!-- bump: patch -->
## What Changed
The graph test servers keep their connections open longer, so a busy test machine no longer drops a request onto a connection the server is closing. Test-only; production servers are unchanged.

## What to Tell Your User
Nothing changes for you. Fewer graph tests fail once and pass on retry.

## Summary of New Capabilities
No new capability.

## Evidence
Studio checks, 12 Dec 2026: graph tests failed their first pass with graph-peer-unavailable, graph-bootstrap-peer-unavailable and fetch failed (three retry rows plus #4654's run and the 18:51 main check). A read placed #4654's failure as a transport error before any response from the in-process peer, not a deadline.
