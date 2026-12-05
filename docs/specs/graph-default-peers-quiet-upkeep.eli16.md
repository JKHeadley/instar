# graph-default-peers: stop the background check from racing the test (plain-English overview)

**What this is.** One of our integration tests, graph-default-peers, checks how two machines that share conversation history react when one of them reports conflicting evidence. It fails now and then, and when it fails on `main` the whole test line goes "suspect" and slows everything down. It failed on 27, 28 and 29 November, was automatically quarantined on 29 November, and failed again on 4 December on code a group run had just passed.

**Why it fails.** Each machine in the test checks in with the other machine from time to time, by itself (a timer every 10 seconds, or when the other machine sends it something). The test sets up its own check by hand and then looks at what the machine refuses. If one of the automatic check-ins is still waiting for the other machine's answer at the moment the test starts its hand-made check, the hand-made check replaces it. When the automatic answer then arrives, it no longer matches, so the machine records the other machine as "reachable but not verified". The test then sees that refusal instead of the one it is checking for. On a quiet machine the automatic check-in is finished long before, which is why the test usually passes. We proved this on the Mac Mini: holding one check-in in flight at that moment makes the old test fail in exactly the same way as on main.

**What changes.** Only the test file. Before it sets up its hand-made check, the test now waits until both machines have finished whatever they were doing, and the 10-second timer never starts in these tests. Every step in these tests is already driven by hand, so nothing they check depended on the timer. No product code changes, so agents behave exactly as before.

**What it does not change.** The real check-ins still run in every real agent. The same overlap can happen for real between two of the agent's own checks, and that is being raised with the owner of that code as a separate fix, not hidden by this one.

**How we know.** On the Mac Mini, the old test with one check-in held at that moment failed exactly as on main, and the fixed file passed 12 of 12 twice.

**What you need to decide.** Nothing. It is a test-only fix.
