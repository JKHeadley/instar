# Side-Effects Review — Unix socket paths that always fit the OS limit

**Version / slug:** `unix-socket-short-path`
**Date:** `2026-12-05`
**Author:** `Echo`
**Second-pass reviewer:** `independent reviewer subagent (two rounds: OBJECT, then CONCUR)`

## Summary of the change

A Unix socket address holds at most 104 bytes on macOS and the BSDs and 108 on Linux, counting the NUL. On 5 Dec 2026, the #4305 E2E lane went red on a 113-byte socket path built under a long TMPDIR. The same limit applies to the product: `listener.sock` (threadline wake socket) and `origin-notice.sock` (Telegram origin notices) live under the agent state dir, so an agent installed in a deep folder gets `listen EINVAL`.

New `src/core/unixSocketPath.ts`:
- `unixSocketPath(dir, name)` returns `<dir>/<name>` when it fits (103 bytes, or 107 on Linux). Otherwise it returns `/tmp/instar-<uid>/<sha256(full path) 16 hex>-<name>`, falling back to hash plus extension. The dir is resolved through symlinks first, so every spelling of one folder gets one address.
- `ensureUnixSocketDir(socketPath)` is called only by listeners. For the short folder it creates it with mode 0700 and refuses a symlink, another owner, or group/other permission bits. For a plain path it does a recursive mkdir of the parent.

Wired into every site that creates, connects to, checks, unlinks or logs the two sockets: `WakeSocketServer`, `listener-daemon`, the `/listener/metrics` route, `instar listener status`, the server boot log line, `TelegramOriginBoot` and `OriginNoticeIpc.listenOriginNotices`.

## Decision-point inventory

- Where a socket lives: unchanged for every path that fits; moved only for paths that would fail to bind today.
- The short folder's safety check: a new refusal, which can only stop a listen that would otherwise use an unsafe folder.

## 1. Over-block

The folder check refuses `/tmp/instar-<uid>` if another user pre-created it, or if its permissions were loosened. That fails only the long-path case, which fails today anyway, and the error names the folder.

## 2. Under-block

Test files that build their own socket paths under TMPDIR (19 files) are not changed here. They are a second step that calls the same helper. Sockets outside these two names are not affected.

## 3. Level-of-abstraction fit

One helper used by both the server and the clients, so the address is derived the same way on both sides with nothing stored or passed.

## 4. Signal vs authority compliance

No judgment call. A deterministic byte count decides the path; the folder check is a hard safety floor.

## 4b. Judgment-point check

None.

## 5. Interactions

- Paths that fit are unchanged, apart from canonical spelling (for example `/private/var/...` for `/var/...`), which is the same file.
- During an upgrade, an old listener daemon and a new server agree for every path that fits; for over-long paths the old code could not bind at all.
- `/listener/metrics` `socket.path` reports the path in use, which may now be under `/tmp/instar-<uid>`.
- `OriginLocalPaths` and the state-coherence registry exclude the socket name inside the state dir; a socket in `/tmp` is outside the state dir, so nothing syncs it.

## 6. External surfaces

No routes or config. `socket.path` in `/listener/metrics` may show a `/tmp` path for deep state dirs.

## 7. Multi-machine posture

Machine-local by nature: Unix sockets never cross machines.

## 8. Rollback cost

A revert restores the old joins. Over-long paths go back to failing to bind; nothing persistent is left except an empty `/tmp/instar-<uid>` folder.
