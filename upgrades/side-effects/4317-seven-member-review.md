# Independent review of seven changes after #4311

The source head is 05e295185765265225d3d75023cd4a3e637c0c2f on e2c90e49, tree 35a9ce1f1775a9ad765bf097c26b6e80a8709d71. Shared test setup is loaded across lanes, so the evidence-bearing tree needs full verification.

The auto-merge wiring changes the way an existing hold updates a pull request title. The REST call sends the literal title using the repository permission already available. The title edit is externally visible. It can fail independently of a verifier run. The test setup keeps the explicit embedding-cache location so model preparation and workers use the same files. The real-model suite list includes the new offline guard. The lightweight push configuration excludes that guard because it lacks model preparation. The full unit lane must execute the guard, and integration and E2E must exercise real-model search. These changes alter the test environment and the scope of push evidence. Product behavior must still be judged by the full-run receipts.

The socket-path change can affect mixed-version peers. An old listener may bind through a short symlink alias even when its canonical path exceeds the operating-system length limit. New peers hash the canonical path. In that case, cycle the old listener and server together so both resolve the same endpoint.

## Second-pass review

**Reviewer:** review_4317

Concur on head 05e29518, tree 35a9ce1f. I reviewed the four harness paths and the fourteen changed inventoried test files. The new environment-conditional cache-propagation test requires an optional parent override. An unconditional allowlist check and the full offline model test remain. The review covered socket endpoints, notification baseline, package parsing, PR hold markers and smoke discovery. The mixed-version socket caveat is recorded above. This is a source and artifact review; the reviewed head still requires a full run.
