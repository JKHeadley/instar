---
title: Skill-driven sign-in repair
description: On a Mac, a short-lived agent session signs a subscription back in the way a person would; the server alone decides whether it worked.
---

When a Claude Code or Codex subscription gets signed out, Instar's automatic sign-in repair
can bring it back. On macOS, with `subscriptionPool.assistedRelogin.navigation: agent-session`,
the browser part of that repair is done by **one short-lived agent session** that follows the
`/subscription-signin` skill (section 3 and its "Agent-run repair" subsection). It looks at the
screen, clicks and types in the account's own normal Chrome, just as a person at the machine would.
It works where the fixed page rules used to stop: Chrome's first-run window, a Google popup, and
permissions pages that are worded slightly differently.

## What the server keeps

- **One helper per machine.** `SubscriptionReloginHelper` holds the machine's browser seat lease.
  It waits (without spending an attempt) while another repair or browser drive has it, or while the
  session limit is full. The operator's approval is kept alive while the repair waits its turn, up to
  60 minutes.
- **A healthy helper account.** The helper runs on another account on the same Mac, never the one
  being repaired. That account must have just made a real authenticated call; for Codex it must also
  pass the CLI's own login check (`CodexLoginStatusChecker`). If no account qualifies, the repair
  waits on the operator, and the dashboard shows **Sign in** so it can be finished from a phone.
- **One small door back.** The helper hands the Claude code back through
  `POST /subscription-relogin/:episodeId/code`. That route is loopback-only, takes a per-episode token
  held only in memory, and accepts only three shapes: the code, a phone-tap request, or a macOS
  permission report.
- **Success is measured, never claimed.** The login must complete, the signed-in email must match,
  and a real call using the account must work. A helper that stops without finishing ends the repair
  as `agent-sign-in-unfinished`.
- **A time limit.** The helper is capped at 15 minutes (less if the login link expires sooner) and is
  shut down on every exit.

Approval is always required on this path. Set `navigation` back to `agent` or `closed` to roll back.

## Is the account really signed in?

`GET /subscription-pool` shows `loginCheck` (`ok`, `signed-out` or `unavailable`) next to each
account's status:

- A Codex account counts as signed in only after a **live** read from the Codex app server. Its
  local usage file is history, not proof.
- A Codex account turns `needs-reauth` when the Codex CLI and the live read both say it is signed
  out, on two polls at least five minutes apart. A network failure never counts.
- Claude's status command is never used as proof, because it reports "signed in" for expired
  sessions. Claude's signal is the authenticated usage read.

A repair that is still waiting after the account was signed in some other way is closed
automatically as `resolved-elsewhere`, once the server has verified the account.

## Reminder for a repair waiting on approval

A repair in "asks you first" mode waits for the operator's tap. If it has waited longer than
`approvalReminderHours` (default 4; 0 turns it off), `SubscriptionReloginApprovalReminder` sends
one reminder for that wait, with a direct link to the Accounts page's "needs you" list. It updates
the same attention item as the first notice, follows the quiet-by-default rules, is held overnight,
and never approves anything itself.

## The Accounts page

The "Accounts" page in the web console, under "Capacity", has two views.

**"Account usage"** shows each account with its limits, how much is used and when each limit resets. A
limit turns yellow at 75 % and red at 90 %. The account your sessions are running on carries the tag "in
use here". You can group by provider or machine, and sort by the soonest weekly reset, by most used or by
name.

**"Sign-in repair"** lists the sign-ins of every machine. An account can be "signed in", "signing in",
"needs sign-in", "signed in (not re-checked)", "sign-in not confirmed; still checking" or "holds another
account's login". Tap "Repair" or "Set up" to begin. You enter your PIN once, open the sign-in page, and
send the code back if there is one. All of this works from a phone. You can cancel a sign-in, or start it
again when a link has expired.

Under "Sign-in repair settings" you tick machines. "Turn on for ticked machines" lets repairs begin there
without asking you each time, and "Switch ticked machines back to asking first" undoes it. The approval
rule for the agent session above still applies.

## Which account is in use, and why it changes

A healthy account is not the same as the one in use. Instar asks Claude's own program which login is
active, and says "unknown" when it gets no clear answer.

Sessions can change accounts for these reasons:

- **The limit was reached.** The session moves to an account of the same kind that still has room. This
  is on by default and needs at least two usable accounts. `subscriptionPool.wallRescue.enabled: false`
  turns it off, and so does `autoSwapOnRateLimit: false`.
- **The limit is close.** When this is enabled, a session moves before it reaches the limit.
- **The login expired.** A session stuck on the "Login expired" screen moves to an account that is
  signed in and continues its conversation there.

## Sign-in history

Every time an account is signed out, repaired or signed in again it is written down, with the cause. You
can look back up to 30 days and see how many cases were resolved, are open or were cancelled. This helps
when the same account keeps signing out.

## For developers

| What | Route |
|---|---|
| Account in use | `GET /subscription-pool/in-use` |
| Sign-in history | `GET /subscription-pool/login-history` (7 days unless `days` says otherwise, at most 30; `accountId`, `limit`, `summary=1`) |
| Sign-ins that are not finished | `GET /subscription-pool/pending-logins` (`?scope=pool` for every machine) |
| Start, finish, cancel a sign-in | `POST /subscription-pool/enroll`, `POST /subscription-pool/enroll/:id/complete`, `POST /subscription-pool/enroll/:id/cancel` |
| New links for expired ones | `POST /subscription-pool/enroll/reissue-expired` |
| Start one from the page (PIN) | `POST /subscription-pool/matrix/start-cell` |
| Correct an account's email from its own login (PIN) | `POST /subscription-pool/:id/repair-email` |
| One account and its usage | `GET /subscription-pool/:id`, `GET /subscription-pool/:id/quota`; `POST /subscription-pool/poll` reads usage now |
| Move a session | `POST /subscription-pool/swap` |
| Moving at the limit, and before it | `GET /subscription-pool/wall-rescue`, `POST /subscription-pool/proactive-swap/check` |
| Login used by the agent's own small background calls | `GET /subscription-pool/internal-login` |

The parts that read a login:

- `InUseAccountResolver` finds the account in use. `SubscriptionLoginLedger` keeps the sign-in history.
- `CliLoginStatus` runs Codex's own login check, after proving that the check can say no.
- `FreshProbeScheduler` decides when a login is worth a fresh test.
- `LoginExpiredSignature` recognizes the "Login expired" screen, and `LoginLineJudge` asks a model about
  one masked line when the wording is unknown.
- `InteractiveLoginExpiredRecovery` moves a session off that screen.
- `InternalCallLoginHealth` says so once when the server's own login stops working.
- `SubscriptionAccountEmailRepair` corrects an account's email address.

The parts that repair one:

- `SubscriptionReloginPolicy` decides whether a sign-out can be repaired. It covers Claude Code and Codex.
- `SubscriptionReloginOrchestrator` leads one repair step by step, and `SubscriptionReloginRuntime`
  connects it to the machine.
- `PlainChromeReloginBrowser` opens Chrome on a Mac the way a person would, without a debugging connection.
- `ReloginLastResortProvider` is a stand-in model for when the only account is the one that is signed out. It
  works only with an API key you put in the vault for this purpose.
- `SubscriptionReloginOperatorConfig` holds the repair setting you see, and
  `SubscriptionReloginRemoteConfigure` checks a change to it that comes from another machine.
- `SubscriptionReloginAttention` tells whether a notice about a repair is over.

The parts that follow usage: `QuotaHistoryLedger` keeps past readings, `AccountChoiceShadowLog` notes which
account the rule picked, and `ManualQuotaBalance` spreads Codex work only when it is asked to.

See also [Codex account pool](/features/codex-account-pool) and [Account Follow-Me](/features/account-follow-me).
