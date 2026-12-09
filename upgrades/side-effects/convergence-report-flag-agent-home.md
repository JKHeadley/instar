# Side-Effects Review — convergence-report switch read from agent homes

**Version / slug:** `convergence-report-flag-agent-home`
**Date:** `2026-12-09`
**Author:** `Dawn (self-repair session)`
**Second-pass reviewer:** `not required`
**Change class:** `Change class: correction — corrects: .husky/pre-commit read specReview.requireConvergenceReport only from checkout paths that do not exist on a fleet of standalone agents (measured on two machines) — surface: an operator who turns the switch on in their agent config now gets the stricter commit rule`

## Summary of the change

`.husky/pre-commit` exports `INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT=1` when an instar config sets `specReview.requireConvergenceReport: true`. It looked only at `<main checkout>/.instar/config.json`, `<main checkout>/instar.config.json`, `./.instar/config.json` and `./instar.config.json`. On machines whose agents live in standalone homes, none of those exist; the live config is `~/.instar/agents/<agent>/.instar/config.json`. So the switch was unreachable. This change moves the reading into `scripts/lib/convergence-report-flag.cjs` (testable) and adds `$INSTAR_STATE_DIR/config.json`, `$INSTAR_AGENT_HOME/.instar/config.json` and every `~/.instar/agents/*/.instar/config.json` to the candidates. Files: `.husky/pre-commit`, `scripts/lib/convergence-report-flag.cjs`, `tests/unit/convergence-report-flag.test.ts`.

## Decision-point inventory

- `.husky/pre-commit` → whether to export `INSTAR_DEV_REQUIRE_CONVERGENCE_REPORT` — modify — more config locations are read; any `true` turns it on.
- `scripts/instar-dev-precommit.js` report-backing check — pass-through — unchanged; it already reads the env var.

---

## 1. Over-block

The stricter rule now applies when ANY agent home on the machine sets the switch. On a machine with several agents where one operator opted in and another did not, commits to the instar repo from that machine all get the stricter rule. That is intended: the switch only asks that a convergence report file exist, the formal StageTransitionValidator already requires that report unconditionally, and the switch is a dev-repo setting, not a per-agent behaviour. With the default (false everywhere) nothing new is blocked.

---

## 2. Under-block

An agent home outside `~/.instar/agents/` that is not named by `$INSTAR_STATE_DIR` or `$INSTAR_AGENT_HOME` (for example a project-bound agent in some unrelated directory) is still not read. Read errors still fail open, as before.

---

## 3. Level-of-abstraction fit

Right layer. The precommit script deliberately reads no config (it runs before compile), and the hook is the documented read-point. The agents-dir convention mirrors `standaloneAgentsDir()` in `src/core/Config.ts` and `enumerateSafeRoots()` in `src/core/AgentWorktreeDetector.ts` (disk scan, not the shared registry file).

---

## 4. Signal vs authority compliance

**Required reference:** [docs/signal-vs-authority.md](../../docs/signal-vs-authority.md)

- [x] No — this change has no block/allow surface.

This change only decides whether an existing, operator-chosen strictness setting is read. The blocking authority stays in `scripts/instar-dev-precommit.js`, unchanged.

---

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. Reading a boolean the operator set is an invariant lookup.

---

## 5. Interactions

- **Shadowing:** runs at the same spot the inline `node -e` ran; nothing before or after it changes.
- **Double-fire:** none; it only sets an env var for the next step.
- **Races:** reads files only.
- **Feedback loops:** none.

---

## 6. External surfaces

Visible only to people committing to the instar repo on a machine where some agent config sets the switch to true. No runtime, agent, user, or external-system change. No operator-facing actions.

---

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

---

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

---

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: a git hook reads config on the machine where the commit is made, and that is the only machine it can affect. No notices, no durable state, no URLs. No status surfaces changed.

---

## 8. Rollback cost

Pure code change in a dev-time hook. Revert the commit. No persistent state, no agent state, no user-visible regression.

---

## Conclusion

The switch existed, was documented, and could not take effect on a fleet of standalone agents. The change makes it reachable without changing the default. Clear to ship.

---

## Second-pass review (if required)

Not required: Tier 1, dev-time hook, no block/allow surface of its own, default unchanged.

---

## Evidence pointers

- `tests/unit/convergence-report-flag.test.ts` — 9 tests, all passing.
- Live check on the machine that made this change: the new reader lists `~/.instar/agents/<agent>/.instar/config.json` as an existing candidate (all four old paths absent) and exits 1 because that config sets false.

---

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect in the class-closure lint's scope (`.husky/` and `scripts/` are not agent-authored artifacts under `isAgentAuthoredArtifact`) — not applicable.
