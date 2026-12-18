# Side-Effects Review — Group: single-entry provision (one entry, one machine, one request)

**Version / slug:** `group-single-entry-provision`

**Change class:** capability — ladder: not applicable: no config flag. The sender requires an exact entry and recipient pair in a machine-local allow file.

## What this composition holds

| Member | Record | Requirement |
|---|---|---|
| Single-entry provision: a sender-only operation, `POST /secrets/provision-entry` and `GET /secrets/provision-entry/:requestId`, that sends exactly one vault entry (only `authToken`) to exactly one enrolled machine per explicit request id, under docs/specs/single-entry-provision.md | single-entry-provision.md | Nothing is sent unless the sending machine's own machine-local allow file names that exact entry and recipient pair; each request id is used at most once; the receiver is unchanged |

This group has one member. It names its reviewers and records its decision points and rollback. The group's self-action assessment follows below.

## Decision points
- **Base:** main 171098bb. The member was built on 339ebaaf and carried onto 171098bb unchanged (171098bb is a release-only commit touching none of this group's files).
- **Scope:** src/core/SingleEntryProvision.ts, src/server/routes.ts, src/commands/server.ts, src/server/AgentServer.ts, src/scaffold/templates.ts, src/core/PostUpdateMigrator.ts, with their unit, integration, e2e and wiring tests, the release note, this record and the member record. The spec, its overview and its convergence report are the reviewed, author-approved files.
- **Reviewers:** member code and side effects: Identity and Security Levels, independent non-author, CONCUR on r3 (tree 932ce126) after holds on r1 (stale cached permission, request-id replay after a journal trim, journal durability, journal location, note wording, boot wiring) and r2 (parent folder durability, in-memory state before durability, a credential in a generated command) were fixed. This composition: Jobs and Projects, independent non-author, CONCUR on tree 23c5231f.

## Self-action
unbounded-self-action: none; none added: one send per explicit request id, no loop, retry or timer; an unresolved result blocks that machine and entry until a person reconciles it

## Signal vs authority
Authority is a deterministic local fact: an exact pair in a machine-local file on the sending machine, read fresh at both checks. No model judgment, request body or message text grants anything.

## Multi-machine posture
Machine-local by design. The allow file sits in `.instar/machine/` and the journal in `.instar/state/machine-local/`; backups skip both, the files API refuses both, and git-sync classifies both as never-sync. The member record states the one git fallback path where an unignored file could still be staged. The receiving machine needs its existing receive path on (`multiMachine.secretSync.enabled`).

## Rollback cost
Delete the allow file or remove the pair: the next request answers 503 or 403, with no restart. Reverting the code leaves the journal file in place, which is harmless. A delivered credential is not recalled.

## Second-pass review

**Reviewer:** Jobs and Projects, independent non-author, composition reviewer of this one-member group on 171098bb; CONCUR on tree 23c5231f (static composition: group and member records, spec and report pins, sender wiring, receiver dependency, awareness migration). The member's code and side effects: Identity and Security Levels, CONCUR on r3 (tree 932ce126).
