# Side-Effects Review — Group: the fake blob server holds its keep-alive sockets open

**Version / slug:** `group-test-fake-blob-server-keepalive`

**Change class:** capability — ladder: not applicable: no config flag, the fake blob server used by three feedback e2e tests holds keep-alive sockets open like the other fixture servers

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| tests/fixtures/FakeBlobServer.ts uses holdFixtureSocketsOpen and closeFixtureServer; no assertion, timeout or src change | test-fake-blob-server-keepalive.md | the three feedback e2e tests through Turns; receipts named in the description |

## Decision points
- **Base:** live main at the cut, the commit's only parent.
- **Before READY:** one non-author review, then a focused screen.

## Self-action
unbounded-self-action: none; none added: test only.

## Signal vs authority
No authority added.

## Multi-machine posture
Not a verifier change.

## Rollback cost
Revert the commit.

## Seen before

- **Searched:** upgrades/side-effects for fixture keep-alive
- **Found:** #4659 (graph test keepalive)
- **Differs:** the blob fixture

## Second-pass review

**Reviewer:** Ladder Operations (non-author), 2026-12-19. Source review passed for 2c71c3ab (Ladder Operations 8c51d0e0): fixture, helper and all three teardown callers read; a loopback probe of the actual code reused an HTTP socket after 6.2 s and closed twice cleanly. The historic failure cause remains a hypothesis.
