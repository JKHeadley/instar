# Pairing Recovery — Independent Review, Round 1

Reviewer: `/root/spec_review`, a separate reviewer context from the author. Review performed against the draft and source in `fix/paired-agent-recognition` on December 3, 2026 UTC. No code was changed by this review. This is design evidence, not a claim that implementation has passed.

Related-work body reviewed: `0363565ea2a9da3c6705a81f921bac2741ede5efc89c15900ddc6ac8a0109ecb`. The author was revising the draft during the review; resolutions below distinguish written text from proposed changes. Standards-Conformance Gate: ran, four possible-violation flags, non-degraded, 103 standards checked. Its parent fit judgment resolved `Verify the State, Not Its Symbol` as a fit.

## Verdict

**Changes required.** The non-authoritative catalog and strict trust read are an appropriate security boundary. One constitutional design problem remains: the historical information is described as continuity-bearing memory without an actual durable cross-machine distribution path. A pooled read is useful visibility but cannot be called unified surviving memory. No constitutional amendment is needed to resolve this; the existing obligation is clear.

## Findings and dispositions

### D1 — Multi-machine survival is not established (DESIGN, open)

The catalog is meant to retain knowledge of prior relationships. The rule *An Instar Agent Is Always a Multi-Machine Entity* expressly says that memory cannot finish at `proxied-on-read`: a surviving installed member must not lose information merely because another member is unavailable. The draft names snapshot movement but no transport or durable receipt. `src/core/FileClassifier.ts:142` classifies `.instar/backups/` as generated, so those snapshot files do not obtain git-sync replication by implication; `GitStateManager` also ignores backups. Existing live pairing-result replication is explicitly gated and is disabled in this incident.

The author's proposed pooled read, with source-machine and failed-read provenance, would be honest about reachability and improves diagnosis. It does not resolve survivability when the only holder disappears. Either reuse a genuine existing durable public-memory transport, or clearly separate this change's local backup-artifact repair from any claim that it restores agent-wide remembered relationships and record the remaining continuity defect under its real owner. Merely renaming memory to an operational artifact is not a substantive resolution. A fourth machine-local exception cannot be invented by the author or reviewer.

### D2 — A failed reload must quarantine authority, not only disk writes (DESIGN, addressed in revised draft)

Current mutators change profile objects before `save()`, which historically catches errors. Inhibiting only disk writes would still allow an unpersisted grant in memory. The revised design requires a central guarded accessor used by every manager reader and mutator, with failed-load state cleared only by a successful validated reload. This resolves the design concern if the implementation verifies every direct profile-map access and tests failed reload followed by both grant and pairing mutation, plus an already-dirty timer. Credential and pinned-send consumers already have fail-closed lookup-error paths; their behavior should remain covered.

### D3 — Snapshot-only history must survive later snapshots (DESIGN, addressed in revised draft)

Originally the projection was made only in a snapshot, while later captures consulted only live trust and a restored live catalog. A normal source machine has no live catalog, so loss of trust followed by snapshot rotation could remove its only historical catalog. The revised text merges valid catalogs from completed retained snapshots, then restored catalog and current evidence. That resolves the design issue, subject to tests creating snapshot A, losing trust without restoring A, creating snapshot B and pruning A. Read only listed completed snapshots, not staging directories or arbitrary paths. A malformed old catalog must be diagnosed without being represented as current permission.

### D4 — Avoid unexplained peer-count and name rejection limits (DESIGN, addressed in revised draft)

The gate correctly flagged the initial unspecified row-count and display-length limits. The revised draft removes the new row cap and reuses the existing pairing display-name sanitizer. `packages/threadline-core/src/invite.ts:25,62–67` already truncates display labels to 64 characters. Reusing that presentation rule does not reject a legitimate historical key: a long-name peer remains a candidate identified by the complete fingerprint/key. The existing configured snapshot-retention bound limits which completed local artifacts are searched; it is not a new trust or peer admission threshold.

### P1 — Current pairing versus restored history wording (PRECISION, addressed)

The initial broad sentence that restoration always leaves candidates reconnect-required was too strong when a receiving machine already has a live pairing. The draft's explicit rule that a current completed pairing wins resolves this. Tests must cover a restored candidate plus current mutual verification, not only empty-state restoration.

### P2 — Cross-store cadence flag (assessment: not a second live authority)

The historical catalog deliberately answers a different question from live trust: “what does saved evidence say was known before?” versus “what permission is current?” Equality would be wrong because revocation should leave historical evidence while removing authority. The governing agreement invariant is one-way noninterference: no catalog row may create, elevate or overwrite live trust. Deriving display precedence centrally at every HTTP/MCP read, rather than materialising another live-pairing list, is the simplest robust route. Under that design there are not two authoritative stores requiring a new background equality sweep. Keep a standing regression test for both status surfaces and restore paths. Do not claim that a pre-merge test is runtime periodic machinery.

## Lens assessment

- **Security and adversarial:** Closed allowlist projection and exclusion of raw trust on both capture and old-snapshot restore prevent stale grant resurrection. A matching public key proves address consistency, not renewed human consent. History remains explicitly non-authoritative. Current revokes and pauses win. Reject secret/grant fields by construction and never quote file contents in diagnostics. Backup-origin labels should say that saved records report the prior relationship, rather than asserting a freshly verified connection.
- **Scalability:** Reuse existing completed-snapshot listing and retention. Do not scan transcripts or whole historical message logs for peers, or add hot-path directory walks unrelated to catalogs. A separate recurring monitor is unnecessary for the catalog/live display distinction. A catalog failure must not erase older valid history silently.
- **Integration and deployment:** Sync and compiled worker capture both require coverage. Existing raw-trust custom include lists and old snapshots change behavior intentionally; document that live authority is preserved and history is retained separately. Existing invite flow and PR #4198 approval-persistence work remain the only reconnection mechanism. Wren's mobile first-approver limitation has a separate protocol and owner and should not be represented as fixed here.
- **Decision completeness:** Schema/key checks, ENOENT distinction and no-authority restoration are constrained invariants, not semantic judgment gates. There is no new arbitrary candidate-ranking authority. Unknown historical cause remains unknown. The multi-machine result still requires a design choice before convergence.
- **Lessons and constitution:** *Verify the State, Not Its Symbol*, *Know Your Principal*, *Never Silently Cut the Data a Decision Depends On*, *Observability*, *Security Must Leave a Way Forward*, *Bug-Fix Evidence Bar*, *Side-Effects Review Gate*, *Operator-Surface Quality* and *Mobile-Complete Operator Actions* already govern the defects and remedy. The key missing evidence is an implementation of existing obligations, not a missing constitutional article.

## Simplest robust route and fixed limits

Keep one pure public projection and one status selector, retain the existing approval engine, and harden the existing trust reader. Do not add a second invitation system, generic restore-authority merge, new approval control, or semantic blocker. The snapshot-retention search and existing label sanitizer are the only specified bounds; neither is permission authority. Fixed-limits: no new behavioral quota justified or needed. This reviewer concurs with the no-constitutional-amendment conclusion, but does not concur with convergence until D1 is substantively resolved.
