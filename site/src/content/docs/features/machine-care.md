---
title: Machine Care
description: See when a computer last started, learn which agents can restart it and change the restart schedule.
---

Open **Capacity** in the web console and choose **Machine care** to see when each computer last
started. When enabled, Machine care monitors your computers and can close browser windows the
agent finished using.

:::note
Only development agents can offer sign-up or restart a computer, unless you set
`machineMaintenance.byItself` for that computer. Automatic restarts need your permission for it. The default is practice mode, which records what would have happened
and leaves the computer running.
:::

## The page

Each computer has a status line. Use it to check whether a restart is planned.

| You see | It means |
|---|---|
| "Not signed up, so nothing restarts here." | You have not said yes for this machine. |
| "Restarts about weekly between" two times | It is signed up, and this is its nightly window. |
| “practising only” | The agent records what it would do and leaves the machine running. |
| "Skipped until" and a time | You skipped the next one. |
| "A restart countdown is running now." | You can still stop it. |
| "can't tell" and a reason | The machine did not answer, for example because it is offline. The page does not guess. |

If a computer accepts remote changes, you can skip a restart, undo a skip or change the restart
hours from another computer’s dashboard. To sign up, request a restart or turn off restarts,
open the dashboard on the computer you want to change.

- **Sign up this machine** sends you a card in Telegram. Only the owner can answer it. The card
  names the apps that are open and expires after 24 hours. If you say it is the wrong machine,
  the agent stops asking you to sign it up.
- **Restart now** sends a card that expires after 15 minutes. If you approve, a five-minute
  countdown starts. You can choose **Cancel** during the countdown.
- **Skip once** postpones the next restart by three days. **Undo skip** restores the schedule.
- **Change window** sets the hours, starting the next night. Choose a period of at least two hours.
  **Back to the usual window** restores 03:00 to 06:00 in the computer’s own time zone.
- **Turn off** stops restarts on that computer and cancels any countdown. You can sign up again later.

The dashboard may ask you to sign in again to skip a restart, change the hours or turn off restarts.

## What happens at a restart

1. Your agent checks that a restart is safe now.
2. Running sessions are told to save their place, and get time to do it.
3. The agent requests a restart. Instar never handles the computer’s password.
4. After startup, the agent tries to resume sessions and checks what still works.

**Save your work before a restart.** The agent cannot tell whether you have unsaved documents.

## When it will not restart

The agent skips an automatic restart if any of these conditions apply.

- Someone is using the machine or another person is logged in.
- A system update or a disk operation is running.
- The computer is running on battery power with less than 50% left.
- The computer needs help starting up, for example a password to unlock the disk.
- The agent cannot verify your permission or read the safety checks it needs.

Before an automatic restart, the agent also checks whether another machine is counting down.
For a scheduled restart in a group, another healthy computer must be ready to take over.

If you’re there to help the computer start up, you can still request **Restart now**. The card
warns you if someone is using the computer, the battery is low or the machine started recently.
You can decide whether to continue. An update or disk operation still blocks the restart.

## Saying yes in your own words, and taking it back

You can also give permission in a conversation. Say which computer your agent may restart
automatically. The server checks your original message and reads your later messages before
each automatic restart. If you change your mind, tell your agent to keep the computer running.

You can withdraw permission without providing proof. This also stops a countdown in progress.

The `machineMaintenance.byItself` setting controls automatic restarts. Choose `off` to disable
them, `dry-run` to record what would happen or `on` to allow them after the safety checks pass.
The default is `dry-run`.

On an agent that is not a development agent, setting `on` or `dry-run` also starts the restart
checks on that computer after the next server start. Without the setting, nothing changes there.

## Browser windows left open

When browser cleanup is enabled, Instar periodically asks browsers it opened for finished work
to quit. It never forces them to close. It leaves your own Chrome alone and skips a browser if
it cannot verify that it’s safe to quit. Unsaved input, an active download or a sign-in still
in progress can keep a browser open.

## For developers

`GET /machine-maintenance` returns the state (`?scope=pool` for every machine), and
`GET /machine-maintenance/lock-state` says whether the screen is locked. `unknown` never means locked.

| What | Route |
|---|---|
| Send the sign-up card | `POST /machine-maintenance/enrol/offer` |
| Send the "Restart now" card | `POST /machine-maintenance/restart-now/offer` |
| Record a yes from the owner's messages, or take it back | `POST /machine-maintenance/by-itself/yes`, `POST /machine-maintenance/by-itself/withdraw` |
| Skip, undo, change the hours or turn off locally | `POST /machine-maintenance/skip`, `POST /machine-maintenance/unskip`, `POST /machine-maintenance/window`, `POST /machine-maintenance/remove` |
| Skip, undo or change the hours on a compatible computer | `POST /machine-maintenance/remote-control` |
| Read or change care from the owner’s phone | `GET /mobile/machine-care`, `POST /mobile/machine-care/:machineId/:action` |

The phone can request `skip`, `unskip`, `window` or `restart` for the machine serving its request.
The `restart` action sends the owner a confirmation card. The phone route cannot sign up a computer
or remove it from the schedule.

### Related components

- `RestartGrantReader` checks the owner’s words. If it cannot verify permission, the restart stops.
- `MachineLockStateReader` reads whether a Mac's screen is locked.
- `MachineWedgeJudge` asks a model once about a machine that seems stuck. The answer is a proposal.
- `MachineWedgeNotice` can tell you about a stuck machine, at most once per machine in 24 hours. It is
  off unless you turn it on.
- `MachineEvidenceStore` remembers when each machine was last heard from, also across a restart.
- `RestartCascadeDampener` keeps a minimum time between two server restarts caused by updates.
- `SingleMachineFailoverGapDetector` says when work runs with no second machine to take over.
- `MachineCoherenceSentinel` points out machines that run different versions or settings.
- `IdleAwareCadence` runs background checks less often while nothing is happening.

See also [Multi-Machine](/features/multi-machine) and [Jobs that move with your agent](/features/scheduler#when-another-machine-takes-over).
