# Round 10: scalability review of scope-coherence-per-session

**Verdict: CLEAN** (0 DESIGN, 2 PRECISION)

## Round-9 findings

- **R9-1 (a departed machine's files never swept): resolved.** A peer directory's files are removed after 7 days with no changes, judged by modification time. That also covers a machine whose identity rotated, and an old `local/` directory.
- **R9-2 (the sweep reading every file to learn its owner): resolved.** Ownership is now the directory, `.instar/state/scope-coherence/<machineId>/`, so a session's two files and its temporary files always share a path that decides whose they are.

## Changes since round 9, checked

- **Hooks resolve `machineId` from `.instar/machine/identity.json`:** this adds one small read per hook run that writes. It costs next to nothing beside node starting up, and it's needed only on the paths that write.
- **`GET /scope-coherence?scope=pool`:** this uses the existing pool-read pattern, and each peer returns at most 200 entries. An unreachable peer shows as unknown, not zero, so a failure is visible. The cost is bounded.

## Findings

1. **PRECISION: the unparseable-file rule brings back the file reads the directory layout removed (Multi-machine posture).** "Files that can't be parsed are removed once 48 hours old … and counted separately" means opening and parsing every file in every swept directory on every run, just to classify debris. The mtime rules already remove that debris: own-directory files go at 48 hours and peer files at 7 days, whether they parse or not. **Fix:** drop the parse check. If the separate count matters, take it only from files the sweep is already removing, or from reads that happen anyway (a route reading a named session). Then the sweep stays listing-and-stat only, as §6 says.

2. **PRECISION: empty peer directories are never removed (Multi-machine posture).** Once a departed machine's files are swept after 7 days, its directory stays. Over machine changes and identity rotations, empty directories pile up, and every sweep lists them. That's trivial per directory, but it never ends. **Fix:** once a peer directory is empty, and has gone 7 days unchanged, remove it with `SafeFsExecutor.safeRmdir`.

Nothing else remains in the scalability lens. The hot path is one small read and at most one 4 KB write per changing tool call. Disk is about 4 MB per active machine at the target. The sweep runs async, batched and one at a time. No request waits on a scan.
