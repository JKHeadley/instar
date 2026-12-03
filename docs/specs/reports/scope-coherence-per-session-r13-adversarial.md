# Round 13: adversarial review of scope-coherence-per-session

**Verdict: CLEAN** (no design findings; one precision finding)

Grounded against origin/main source in this checkout.

## Round-12 findings

| Round 12 | Status |
|---|---|
| P1, `safeRmdir` without `recursive` | Resolved: `safeRmdirSync` without `recursive`, with a test. |
| P2, the rejoin race | Resolved: the one-sweep window is accepted and stated (Tests, line 111). |
| New: reset sets `lastActivity`; `local/` leftovers age-swept only, never by the cap; pool merge grouped by machine id with a `truncated` flag per machine and shape validation; the defect pinned by a real run against an authenticated server | Sound. The peer answer is validated, and an older-version peer shows as "unknown (older version)", never as zero. Grouping by machine stops two machines' counts for one key from being merged into one. The Problem statement now presents the 401 as expected and confirmed by the build, not assumed. |

## Adversarial lens

- Bad input and kind gaming: session ids are hashed; machine ids are pattern-checked; the sweep deletes only matching names, after `lstat`, skipping symlinks; peer answers are shape-checked.
- Stale state: aged by modification time; a peer is removed only on positive revocation.
- Authority and provenance: ownership comes from the directory, and each id has one resolver.
- Flooding: per-session caps are held at each sweep, and the record route refuses new sessions past the cap.
- Degradation: an unreadable identity gives a 503 plus a visible resolver outcome; a failed write allows the Stop; a peer that doesn't answer shows as unknown.

Nothing on this lens remains open at design level.

## New finding

**P1 (PRECISION): two descriptions of the unscoped GET response disagree (item 7 against Multi-machine posture).**
- Item 7 (line 50) gives the unscoped `GET /scope-coherence` response as `{ version: 2, sessions: [...] }`.
- The posture section adds `scope: "machine"` and `resolver`, and the pool merge accepts a peer answer only if it carries `scope: "machine"`.
- An implementer who follows item 7 alone would ship a shape every peer rejects, so every machine would always show as "unknown".
- Resolution: state the full response shape once, in item 7, including `scope`, `resolver`, `truncated` and the retention counters, and point the posture section at it.
