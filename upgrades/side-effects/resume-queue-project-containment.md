# Side-Effects Review — resume queue: compare project folders by path component

**Version / slug:** `resume-queue-project-containment`
**Date:** `2026-12-07`
**Author:** `echo (Orders Come Back owner, assigned by the Chief of Staff d9241582)`
**Second-pass reviewer:** `independent reviewer subagent (see the section below)`
**Change class:** `Change class: correction — corrects: CMT-2874 — surface: a stopped session is resumed only in its own project folder or one nested inside it, never in a similarly named neighbouring folder`

## Summary of the change

The resume queue's two folder guards in `src/commands/server.ts` compared paths with `startsWith`, so `/x/echo-2` passed for `/x/echo`: the drainer's `topicBindingMatches` (is the resume folder in the topic's bound project) and `resolveCwd` for the liveness reconciler (is the resolved folder inside the agent home or the project). Both now call `isSameOrInsideDir` from a new shared module, `src/core/pathContainment.ts`, which decides containment with `path.relative` over resolved paths. The Orders start path (`src/orders/orderBridge.ts`, #4325) now re-exports the same function instead of its own copy. The drainer also checked the entry's recorded `cwd` while the respawn started in `entry.worktreePath ?? entry.cwd`; a new `resumeDirectoryOf(entry)` in `src/monitoring/ResumeQueueDrainer.ts` is used by both the binding check and the respawn, so the folder checked is the folder used. Stacked on #4325 (which adds the helper); 6 source and test files (one new source file, three changed, one new and one changed test file) plus these documents. Tier 1: small and fully reversible.

## Decision-point inventory

- Drain-time reality validation `binding-mismatch` (ResumeQueueDrainer.validateReality): tightened, same authority, same fail-safe side (refuse to resume).
- Liveness reconciler `resolveCwd` home/project guard: tightened, same authority (refuse = null).
- Orders start path project check: same function, no behaviour change from #4325.

## 1. Over-block

A session whose recorded folder (or worktree) is a sibling of the bound project, or reaches it only through a differently named symlink path, is no longer resumed; before, a text prefix could pass it by accident. Worktrees under the agent home (the instar convention, `<agent-home>/.worktrees/<slug>`) are nested and still pass. A session that had `cd`-ed into a worktree outside the project was already refused by the old check unless its path happened to share the text prefix. A refused entry is invalidated with `binding-mismatch` and audited, as today. No legitimate same-project resume is refused.

## 2. Under-block

Symlinks are not followed by the binding check (`path.resolve`, as before); `resolveCwd` realpaths first (as before). Case-insensitive file systems compare case-sensitively here, as before. No new under-block.

## 3. Level-of-abstraction fit

One shared pure function at `src/core/pathContainment.ts`, used by the two resume-queue guards and the Orders start path. Each caller keeps its own decision; only the folder comparison is shared. `resumeDirectoryOf` lives next to the drainer that owns the entry shape.

## 4. Signal vs authority compliance

No new authority. Two existing deterministic safety guards on an irreversible-ish action (spawning a session in a folder) are made correct. They are invariants (containment), not judgment.

## 4b. Judgment-point check (Judgment Within Floors standard)

No new static heuristic at a competing-signals decision point. Folder containment is an enumerable invariant.

## 5. Interactions

- Shadowing: `binding-mismatch` runs in the same place in validateReality, before operator-stop and the Chief of Staff stand-down; unchanged order.
- Double-fire: none; the reconciler and drainer use separate deps as before.
- Races: none; pure functions over strings and the existing realpath.
- Feedback loops: none.

## 6. External surfaces

None visible. A session that would have been resumed in a wrong folder is now not resumed; the queue's audit row and attention item record `binding-mismatch` as before.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface — not applicable.

## 6c. Delight the user (Delight the User standard)

No screen a person sees — not applicable.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each machine resumes its own sessions against its own folders and bindings. Nothing replicated changes.

## 8. Rollback cost

Revert the commit. No state, migration or config.

## Evidence pointers

- `tests/unit/path-containment.test.ts`: the helper (same folder, nested, trailing slash, `..foo` inside, sibling with shared prefix, parent, other tree, `..` escape), the Orders re-export is the same function, and production wiring for both server.ts sites and the respawn folder.
- `tests/unit/resume-queue-drainer.test.ts`: six cases through the real drainer with the real helper: cwd equal, nested, sibling; worktree nested, worktree in a sibling project, worktree outside every project. The binding check must see the folder the respawn uses, and only the allowed ones resume.
- New tests fail on the old code and pass with the fix; 124 tests across the touched files pass; `tsc --noEmit` clean.

## Second-pass review

**Reviewer:** independent reviewer subagent (Claude), on the uncommitted diff
**Concur with the review.** No blocking defect. Checked: the helper over resolved paths (trailing slash, `..`, sibling, parent, `..foo`, cross-drive on Windows); the call direction at both server.ts sites; both sides of the `resolveCwd` comparison are realpath'd and a realpath throw still returns null; `resumeDirectoryOf` used by the binding check and the respawn, and no other queue spawn path reads `cwd` (thread recovery and jobs do not); the Orders re-export is the same function. Non-blocking notes: the `cwd-missing` check still requires the recorded cwd even when a worktree is used (stricter than needed, unchanged); the drainer test's stub uses the real helper, so server.ts wiring is proven by the source checks in `path-containment.test.ts`; the first file count in this note was off and is corrected.
