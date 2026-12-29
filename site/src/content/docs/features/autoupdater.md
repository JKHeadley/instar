---
title: AutoUpdater
description: Built-in update engine that keeps your agent current.
---

A built-in update engine that runs inside the server process -- no Claude session needed.

## How It Works

1. Checks npm for new versions every 30 minutes
2. Downloads the update to a **shadow install directory** (`.instar/shadow-install/`)
3. Notifies you via Telegram with a changelog summary
4. Self-restarts with the new version

Since v0.17.3, updates use a **shadow install** pattern rather than global `npm install`. The new version is installed into a local shadow directory, and the server restarts using the shadow binary. This avoids permission issues, keeps updates isolated, and works whether Instar was installed globally or via `npx`.

## Restart safeguards

`RestartCascadeDampener` batches update-driven restart requests that arrive too close together. `PlannedRestartVerifyGuard` holds an ordinary planned restart while a local verification child is running, and pauses new verification starts until the request is consumed. `ServerSupervisor` consumes the request after that hold clears. A forced restart can still bypass the hold.

`UpdateRestartHandshake` records the version expected after a restart and delays the success notice until the new process proves it is running that version. `StaleProcessGuard` separately detects when a long-running process has older code or configuration than the files on disk. Lifeline restarts caused by health or version skew use `RestartOrchestrator`; they have different rules from an update-driven server restart.

## Status

```bash
curl localhost:4040/updates/auto
```

Returns last check time, current version, available version, and next check time.

## Manual Check

```bash
curl localhost:4040/updates
curl localhost:4040/updates/last
```

## Match the release on the leading computer

When one computer in your agent’s pool falls behind, you can ask it to install the same release as the computer that leads the pool. This works even when automatic repair of test computers is off.

On the leading computer, use the local authenticated API to send `POST /updates/apply/peer`. Supply the other computer’s identifier and the exact release running on the leader. For example, if the leader runs version 1.3.2471, use a body like this one.

```json
{"machineId":"peer-id","version":"1.3.2471"}
```

The receiving computer checks the signed request against its own view of the leader and the release that computer recently reported. If it already has that release, it does nothing. It refuses to install an older release. A busy installer, an active verification run or a hold can also stop the update.

The answer tells you whether installation succeeded and whether a restart was requested. A restart can wait. Check the running version on the receiving computer afterward. If the connection breaks, check that computer before trying again.

An older receiver may decline the request because it does not recognise the command. Check which computer leads the pool and update the receiver locally once if needed.

## No Session Required

Previous versions used a `update-check` prompt job that spawned a Claude session to check for updates. The AutoUpdater replaces this with a lightweight server-side check -- no Claude session needed, no quota consumed.
