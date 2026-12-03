# Side-Effects Review — Per-job Code Mode

**Version / slug:** `job-code-mode`
**Date:** `2026-11-28`
**Author:** `echo (engine feature optimization session)`
**Second-pass reviewer:** `independent subagent (see Second-pass review)`

## Summary of the change

A job may set `codeMode` (`on|off`, `src/core/jobCodeMode.ts`), so one week of agent-owned jobs can run with Claude Code's experimental Code Mode. The Chief of Staff chose agent-owned jobs over a person's conversation (messages 15d22a08 and 3e6074bd). Code Mode starts only from the launch environment and only in an interactive session, and each login shows a one-time consent screen. So:
- The value is carried through every job-definition path (`advisorModel`'s paths). `JobScheduler` passes it to `spawnSession`.
- A non-confined Claude Code job with `on` asks for the existing interactive job lane, whatever `subscriptionPathMode` says. The existing capacity and memory gate decides. When the Code Mode request alone asked for the lane, a refusal is reported internally (`SessionManager.codeModeJobLane`) and is not counted toward the June-15 reroute's F6 alarm.
- On that lane, the login's two Code Mode consent flags are pre-answered: `ensureInteractiveReady`'s new `codeModeConsent` option, using the same atomic, credential-preserving write as the onboarding flags. It applies only to that launch's login, and only because the job opted in.
- The interactive Claude Code builder sets `CLAUDE_CODE_EXPERIMENTAL_CODE_MODE=1`, recorded as an applied env-channel feature. Headless Claude Code records `headless-lane`. Other engines and confined jobs record `not-supported`; confined jobs go through a record backstop. An out-of-enum value records `invalid`.
- A Code Mode job's lane lifetime is `max(45, its declared duration)`.
- A launch stuck at the consent screen is named in an internal report.

Tier 1: off unless a job sets it. A revert undoes the code; the seeded consent flags stay and do nothing on their own. Stacked on `job-advisor-model` and merges after it.

## Decision-point inventory

- **Loader enum check on `codeMode`:** added. It is a closed enum, refused at load.
- **A Code Mode job asks for the interactive lane:** added. It gates nothing new, because the existing gate still holds authority over admission.
- **The reroute gate's requester:** modified. It changes only the report and the F6 accounting for Code Mode-only requests.
- **Consent pre-answer:** added, scoped to an opted-in launch's login.

## 1. Over-block

None. Nothing new is refused at runtime. A job naming any value other than `on` or `off` is refused at load, with the field named.

## 2. Under-block

- **The record says "sent", not "used":** `applied` means the switch was in the launch environment. Whether the model actually wrote scripts shows only in the transcript (REPL tool calls), and the trial reads that.
- **Renamed consent keys:** if a later Claude Code renames the consent keys, the session waits at the consent screen until its lifetime cap. The new internal report names that cause.

## 3. Level-of-abstraction fit

The setting is a per-job launch intent, beside `thinkingMode` and `advisorModel`, translated by the launch builders and recorded in the launch record. The lane choice reuses the existing interactive job lane and its gate rather than adding a lane. The consent pre-answer reuses the existing first-run seeding function.

## 4. Signal vs authority compliance

No new blocking authority. The capacity and memory gate keeps its authority. The new reports are signals, and internal only.

## 4b. Judgment-point check (Judgment Within Floors standard)

No judgment point. All decisions are deterministic, as classified in the spec.

## 5. Interactions

- **The June-15 reroute:**
  - With `force` set, a Code Mode job was already rerouted, so only the env switch is new.
  - With `off` or `auto` set, Code Mode jobs now use lane slots. The gate's per-kind admission cap still applies; scheduled jobs use the job slot reservation.
  - Their refusals stay out of F6.
- **Default-login first-run check:** the Code Mode branch answers a superset of it, then marks it done.
- **Advisor:** both can be set together and are recorded independently (unit-tested).
- **The thinking-mode graduation counter:** already filters to `thinkingMode`.
- **Self-action gate:** not applicable. Nothing here kills, retries or restarts. The lifetime cap is the existing reap.

## 6. External surfaces

- **Job history:** launch records gain a `codeMode` entry, which is additive.
- **Login folders:** a login's `.claude.json` gains two consent flags, only when a Code Mode job launches under it.
- **Model behaviour:** Code Mode changes how the model runs tools. The guard test (2026-11-27) showed hooks still see and block every inner call.

## 6b. Operator-surface quality

No operator surface. Not applicable.

## 6c. Delight the user

Screenshots: no visible change. Job reports read as before, and the difference is in their cost.

## Framework generality

The setting goes through the framework abstraction: one neutral per-job field, translated or dropped by each engine's launch builder (Standard: Framework-Agnostic, and Framework-Optimizing). Code Mode is a Claude Code feature, so only the interactive Claude Code builder sends it. For each framework:
- **Codex, Gemini, Pi, Grok:** they record `not-supported`, with their argv and env byte-identical to a launch without the field. This is unit-tested for every engine on both builders.
- **Headless Claude Code:** records `headless-lane`.
- **A future engine:** defaults to `not-supported`. The lane choice applies only when the launching framework is `claude-code`.

## 7. Multi-machine posture (Cross-Machine Coherence)

- **The setting:** `unified`. It lives in the job manifest, which follows the job to whichever machine runs it, including the private portable transfer. An older receiving machine refuses the key at import.
- **The consent flags:** machine-local by design (physical-credential-locality). They are written into the login folder on the machine that launches the job, next to that login's credentials, and are seeded at launch wherever the job runs.

## 8. Rollback cost

A revert. An older loader ignores the unknown manifest key, so the job runs headless as before. The consent flags left in a login do nothing without the environment variable.

## Conclusion

Safe to ship as Tier 1, after `job-advisor-model`.

## Second-pass review (if required)

**Reviewer:** independent subagent, read-only (no tests run), 2026-11-28.

Round 1: concern raised. The findings and what was done:
1. Blocking. Under `off`, a refused Code Mode lane request sent an owner-visible report and fed F6. Fixed: there is now a requester argument, an internal-only report and no F6 count, and a spawn test covers it.
2. The 45-minute lane cap ignored the job's duration. Fixed: the cap is now `max(cap, declared duration)`.
3. A renamed consent key would fail silently. Fixed: an internal report now names the consent screen.
4. Tidy-up in the default-login branch. Fixed.
5. The env wiring and record were found correct. No change.
6. Test gaps. The refusal case is added. The confined-spawn and pinned-home-through-spawnSession cases are not added, because the confined harness needs the full confinement wiring. The backstop and `ensureInteractiveReady` are tested directly.
7. Docs. Updated.

Round 2: **Concur with the review.** All round-1 fixes verified. Two non-blocking notes, both taken: the prompt is no longer typed into a detected consent screen, and the spec now says a stuck session holds one lane slot until its cap.

## Evidence pointers

- `tests/unit/job-code-mode.test.ts` and the codeMode block in `tests/unit/job-launch-spawn.test.ts`, plus the reroute, first-run, budget, portable-job and scheduler files listed in the PR body. Every batch was five whole files on the M5 via the heavy-work wrapper and exited 0.
- `tests/integration/job-code-mode-roundtrip.test.ts`, for the helper host.

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect. Not applicable: this is a new capability in shipped code.
