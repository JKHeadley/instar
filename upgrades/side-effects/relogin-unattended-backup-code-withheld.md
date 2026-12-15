# Side-Effects Review — An account with a saved backup code can repair its sign-in unattended; the backup code stays withheld

**Version / slug:** `relogin-unattended-backup-code-withheld`

**Change class:** correction — corrects: observed: the Mac mini's sign-in repair for the operator's own account is always offered as an approval tap although the Mini runs unattended repair, because its Google profile binds a backup code — surface: unattended sign-in repair for an account whose Google profile binds a backup code runs on the fixed driver instead of a helper session

## What changes
- `src/core/SubscriptionReloginRuntime.ts` (the only source file):
  - An unattended repair of an account whose Google profile binds a `backupCode` entry no longer runs the helper session, because a helper session has general vault access. Instead, it runs on the fixed server-side driver (`AnthropicReloginBrowserDriver`) with the closed page-class table. On machines without a helper, this is the same path that already runs unattended repairs (`tests/integration/subscription-relogin-runtime.test.ts`, "honors the backup-code boundary during unattended Codex repair").
  - On that path the backup code is denied by construction, not by instruction:
    - `secretRefs` leave out `backupCode`.
    - `takeBackupCode` is absent.
    - The driver's `resolveSecret` is wrapped so that it returns nothing for the backup entry's vault name.
    - Agent navigation and the last-resort model are not used.
  - The fixed driver already stops at a Google backup-code page in unattended mode (`operator-only / agent-hard-line / unattended-backup-code-forbidden`). That settles the repair to the operator with no slow retry.
  - `preAttempt` returns ok for such an episode without taking a helper seat. The drive event is `browser-drive-started`.
  - Admission no longer holds every backup-bound account at approval when a helper exists. It now holds only an account whose backup entry shares its vault name with another binding (the profile registry allows that), because a shared name would defeat the guarded resolver. The drive refuses the same case again, by name, for a resumed attempt that skips admission.
  - The early drive-time refusal (`unattended-backup-code-forbidden` before the helper) is replaced by this routing.
- `tests/integration/subscription-relogin-agent-session.test.ts`, which uses a synthetic vault: the case "a backup-code account is always held at approval" is replaced by three cases.
  - Unattended with a bound backup code: no helper is spawned, the fixed driver repairs to a verified success with no tap, and the resolver never receives the backup entry's name.
  - A backup-code page: the repair settles operator-only / agent-hard-line, is never retried over 60 simulated hours, no backup code is filled, and the backup name is never resolved.
  - A backup entry sharing the password's vault name: the repair stays suggested in approval mode, and neither the helper nor the browser starts.

## Decision-point inventory
- Drive routing (new): unattended and a bound backup code means the fixed driver only. Deterministic, and invariant by design: it is the security boundary.
- Admission: `backupCodesLow` is now fed by the shared-name check instead of "has a backup code and a helper exists".

## 1. Over-block
A shared-name account still waits for a tap. That is rare, and the registry's own test is the only known instance. An account whose sign-in needs a page the closed table cannot read now fails on the fixed driver, where the helper might have got through. The repair then goes to the operator, exactly as it did before this change.

## 2. Under-block
Nothing on the unattended path of a backup-bound account can read the backup entry through Instar: no agent session is started, and the only resolver given out refuses that name. The fixed driver's `supervise` step chooses among allowed page actions. It never chooses or receives a secret name. Approval-mode repairs are unchanged: the operator's tap still lets the helper or driver use a backup code, as before.

## 3. Level-of-abstraction fit
The denial lives at the one place that hands out drivers and resolvers (the runtime's drive), not in a prompt.

## 4. Signal vs authority compliance
No new authority. The routing narrows what an unattended repair can reach.

## 5. Interactions
- Helper seats are not taken for these episodes, so `releaseAttempt` releases nothing.
- The last-resort model is not used for these episodes.
- Breaker, attempt cap and slow retry are unchanged.

## 6. External surfaces
On a machine in unattended mode, a repair for such an account starts without the operator's tap and runs the server-side Chrome driver on that account's profile. No route or field changes.

## 7. Multi-machine posture
Machine-local by design: each machine's repair reads its own mode, vault bindings and profiles. Nothing new is stored.

## 8. Rollback cost
Revert the commit. Affected accounts go back to approval taps.

## Self-action
unbounded-self-action: none; none added: an unattended repair runs under the existing admission, attempt cap, slow-retry and breaker limits.

## Evidence
- Token Pacing's 13 Dec sizing and its read-only Mini read on 14 Dec, 14:41-14:43 PT: the operator's Google profile on the Mini binds a password entry and a backup-code entry, so `helperHasBackupCode` is true and the next repair would again be approval mode. The 13 Dec repair row was offered as approval.
- The Chief's ruling of 14 Dec: unattended repair is allowed only if the backup code is denied by construction (no general vault access on that path), and a second step it cannot pass stops at the real challenge and is reported.

## Seen before

Searched: backupCodesLow | helperHasBackupCode | unattended-backup-code-forbidden (git log -S on src at main 9aed0ab0, 2026-12-14)
Found: 2026-11-26, pull request 3920 kept single-use backup codes out of unattended repair and, on the helper path, held every backup-code account at approval
Differs: the account is no longer held at approval; its unattended repair runs only on the fixed driver, whose resolver refuses the backup entry

## Second-pass review

**Reviewer:** Echo Identity and Security Levels, independent non-author: CONCUR on 6a4a5b59fd31 (tree ee153483). The unattended path for a profile with a backup binding excludes the helper and agent navigation, omits the backup reference and the spending callback, and refuses that resolver name; the drive repeats the shared-name refusal for resumed attempts; the synthetic cases cover success, a challenge with no retry, and a shared name. Source review only; the tests run in the focused screen.
