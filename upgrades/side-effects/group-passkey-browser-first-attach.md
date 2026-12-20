# Side-Effects Review — Group: Passkey Browser Startup

**Version / slug:** `group-passkey-browser-first-attach`

**Change class:** correction — corrects: observed: Chrome sometimes times out during initial attachment before the passkey test navigates — surface: the test file allows one fresh browser only after the exact initial timeout and confirmed exit

## What this composition holds

| Member | Record | Screen |
|---|---|---|
| Passkey fixture, startup helper and refusal tests | passkey-browser-first-attach.md | Real Chrome and unit controls under both configurations |

## Decision points

The sole member is a test-only correction. The original file checks and all product deadlines stay in force.

## Signal vs authority

The visible count carries no authority.

## Multi-machine posture

The test uses the existing local browser lane and disposable profiles.

## Self-action

unbounded-self-action: none. One shared retry per file. No recursive call or background task.

## Rollback cost

Revert this change. Existing test receipts have no operational effect.

## Seen before

- **Searched:** History of the passkey browser fixture, browser lane and Chrome launch code.
- **Found:** On 2026-12-19 at 22:44 and 23:37 Pacific, Chrome timed out on Target.setAutoAttach before navigation. On 2026-12-20 the same timeout appeared during the full check and one isolated repeat. #4468 serialized test Chrome launches. The fixture warms the first browser and the pipe has a 30-second launch ceiling. The Studio still recorded the initial attach timeout in two different cases on 85bb8270.
- **Differs:** The new allowance covers a failed real launch after warm-up and cannot repeat a security assertion.

## Second-pass review

**Reviewer:** Ladder Operations. Requested on 20 December 2026. The pull request description carries the result.
