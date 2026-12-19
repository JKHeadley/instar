---
title: "Audit log default never writes into an installed package"
slug: "audit-log-default-not-in-installed-package"
author: "Echo (Small Failures)"
review-convergence: "2026-12-19T18:50:45.656Z"
review-iterations: 2
review-completed-at: "2026-12-19T18:50:45.656Z"
review-report: "docs/specs/reports/audit-log-default-not-in-installed-package-convergence.md"
related-work-review-sha256: 615ef944c8b11be00347bdc225bc650969587d10f58e396224bcb4758559ffb8
cross-model-review: "degraded-all-rounds"
cross-model-review-reason: "codex-cli timeout in all three attempts"
single-run-completable: true
frontloaded-decisions: 6
cheap-to-change-tags: 0
contested-then-cleared: 4
approved: true
approved-by: "Echo (author), after the approver review by Ladder Operations (non-author), message 5773ebb0, 2026-12-19: the r3 design as reviewed, digests 1845aa6b (spec), a0888705 (overview), 77dd2fd7 (report)."
---

# Audit log default never writes into an installed package

**Status:** short spec (Chief 039ca433, amended 5becc71e, 19 Dec 2026), Tier 2 per Ladder Operations 5821b11f. Owner: Echo, Small Failures.

## Problem statement

SafeGitExecutor and SafeFsExecutor write their audit lines (destructive-ops.jsonl, credential-resolution.jsonl) to INSTAR_AUDIT_LOG_DIR when it is set, and otherwise to `<cwd>/.instar/audit`.

On 19 Dec 2026 a process ran the live 1.3.2258 code with its working directory inside the Studio's installed package (`.instar/shadow-install/node_modules/instar`). It wrote 172 rows there between 07:26:01 and 07:26:06 PT. The install console's incumbent check then refused the 2261 stage at 09:22:15 ("Installed incumbent package has an extra file"). A machine whose install is refused stays on old code until someone finds and removes the file.

## Proposed design

The default folder stays `<cwd>/.instar/audit` unless the working directory is inside an installed instar package, meaning a path segment `node_modules` directly followed by `instar` after `path.resolve`. In that case the lines are redirected, not skipped (Chief 5becc71e); a write that then fails is handled as below. They go to:
- `<INSTAR_STATE_DIR>/audit`, when INSTAR_STATE_DIR is set, absolute, and itself outside any installed package (Ladder Operations 266e6060: a state path inside the package cannot redirect back inside);
- otherwise `~/.instar/audit`.

The redirect is noted once per process on stderr, shared by both writers. The note says "agent state" or "per-user" and never names a path.

An empty INSTAR_AUDIT_LOG_DIR now counts as unset for both writers (Ladder Operations 263ed4a0). The destructive-ops writer already did this. The credential-resolution writer used to write a relative file in the working directory. A set INSTAR_AUDIT_LOG_DIR and INSTAR_AUDIT_LOG_DISABLED=1 behave as before.

Both writers stay fail-soft for write errors, as today; a failure to compute the path propagates, as process.cwd() always did (see the unmeasurable case below). A destructive-ops line that cannot be written (full disk, no permission) is lost with a stderr note. A credential-resolution line that cannot be written is lost silently, as today (its catch is marked silent-fallback-ok). This change does not add a delivery guarantee or a new note.

SafeFsExecutor reaches the same default through SafeGitExecutor's appendAuditEntry, so it changes with no edit of its own.

Tests are unit-only. The change is a pure path selection with no route and no injected dependency, so there is nothing for an integration or end-to-end tier to wire. The unit test drives the real writers against a real package-shaped folder on disk (`.../shadow-install/node_modules/instar`), mocking only process.cwd() and the home folder, and checks that nothing appears under the package and that the lines land in the chosen folder. It does not run the installer's incumbent check itself; that check refuses only an extra file, which the test shows is not created. The mock Pi run covers it under Tier 2.

No fixed numeric limits are introduced (fixed-limits: none).

### Parent standards

- **Never Silently Cut the Data a Decision Depends On:** an audit line is evidence for later decisions, so a line whose usual folder is unsafe is moved, not dropped.
- **No Silent Degradation to Brittle Fallback:** the move is said once on stderr, so a reader learns that the lines moved and to which kind of folder (agent state or per-user).
- **Updates first (operator rule, 10 Dec 2026):** a stray file must not hold an update that other work waits on.

### What the package check reads (symbol and state)

- **Symbol:** the text of the working directory after path.resolve, read for a `node_modules` segment directly followed by `instar`.
- **State it stands for:** a write to `<cwd>/.instar/audit` would land inside an installed instar package.
- **Corroboration:** process.cwd() returns the symlink-resolved path on macOS, so the working-directory side is the real location. The state and home folders are not resolved. That is the documented limit under Not covered, not a claimed proof.
- **Unmeasurable:** the path is computed before each writer's try block, as it was before this change. If process.cwd() throws (deleted working directory), the error reaches the caller exactly as it did before. One new case: inside a package with no usable INSTAR_STATE_DIR, os.homedir() is read, and it throws only when the user has neither HOME nor a password entry. Then the error also reaches the caller. The check never decides from a missing value.

### Why redirect, and to these folders

The audit is evidence, so a line is kept even when its usual folder is unsafe. INSTAR_STATE_DIR is the one variable that names the agent's state directory, and the scheduler sets it for job scripts. When it is missing, `~/.instar/audit` is a fixed per-user folder outside every package. Which process ran inside the package on 19 Dec is SBU's read-only attribution (Chief 039ca433), not this change.

## Decision points touched

- Whether the working directory is inside an installed instar package — invariant; basis: enumerable-domain; evidence: npm installs a package named instar at a path whose segments contain `node_modules` immediately followed by `instar`, and the installer's incumbent check refuses any extra file under that folder (refusal of the 2261 stage, 19 Dec 2026 09:22:15 PT).
- Which fallback folder receives a redirected line (state audit folder, else home audit folder) — invariant; basis: external-constraint; evidence: the installer's incumbent check refuses any extra file inside the package (19 Dec 2026 09:22:15 PT), and a dropped line is irreversible loss of evidence the Chief ruled must be kept (5becc71e); the state folder is used only when absolute and outside the package, else the fixed home folder.
- How often the redirect is noted (on the first redirect in a process, both writers) — invariant; basis: external-constraint; evidence: the note goes to the stderr of the same process on every audited write, which can be hundreds per minute (172 rows in 5 s on 19 Dec), and the per-event record is the audit line itself in the redirected folder. A later change of environment or working directory in the same process is not re-noted; its lines are still kept.
- Whether an empty INSTAR_AUDIT_LOG_DIR counts as set — invariant; basis: enumerable-domain; evidence: the variable is either unset, empty or a path; an empty value already means unset in the destructive-ops writer, and the credential writer now matches it (Ladder Operations 263ed4a0).


## Multi-machine posture

- Audit lines — machine-local-justification: hardware-bound-resource. Each line records a git or file operation on that machine's own disk, as today. This change adds no new surface and leaves the existing posture unchanged: it moves only the default folder on that machine. Nothing replicates audit lines now.

## Frontloaded Decisions

- Redirect instead of skipping the line: decided by the Chief (5becc71e).
- Fallback order (state audit folder, then home audit folder): decided by the Chief (5becc71e) and Ladder Operations (266e6060).
- Empty override counts as unset: decided by Ladder Operations (263ed4a0).
- Tier 2 with a mock Pi run: decided by Ladder Operations (5821b11f).
- Rollback: revert the commit. The code then writes inside the package again; lines already in the state or home audit folder are harmless leftovers. No config, hook or template changes, so no migration.
- The stray folder already in the Studio's installed package is Safe Build Updates' (SBU 8a157fcb, 19 Dec 09:27); this change prevents new ones and does not remove old ones.

## Open questions

*(none)*

## Maturation plan

- **test-agent-live:** The focused screen (69 unit, 14 integration and 13 e2e files) and the mock Pi run on the change; the unit test drives the real writers against a real package-shaped folder.
- **dev-agent-live:** After Echo installs the release, a process started inside the Studio's installed package leaves no .instar folder there, and the next stage's incumbent check passes.
- **fleet:** The next release carries it on normal installs and updates; nothing is switched on separately.
- **graduation criterion:** No install refused for an extra audit file under the installed package after the release, and redirected lines present in the state or home audit folder when such a process runs.
- **dark-window:** None. This is a default-folder correction with no runtime switch; an explicit audit folder or INSTAR_AUDIT_LOG_DISABLED=1 still overrides it.
- **ladder:** not applicable: default-folder bug fix with no switch to climb

## Related work

```related-work-json
{
  "observedAt": "2026-12-19T18:37:26Z",
  "paths": [
    "src/core/SafeGitExecutor.ts",
    "src/core/SafeFsExecutor.ts"
  ],
  "keywords": [
    "INSTAR_AUDIT_LOG_DIR",
    "destructive-ops.jsonl",
    "credential-resolution",
    "audit log",
    "shadow-install",
    "incumbent"
  ],
  "semanticScope": "Where the git and file-operation audit writers put their lines when no audit folder is set, and whether anything else already moves them out of an installed package.",
  "mergedLookbackHours": 168,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio agent server at 18:38Z returned 35 projects; none mentions the audit writers, INSTAR_AUDIT_LOG_DIR, destructive-ops or the installed package.",
      "locator": "evidence:studio-get-projects-20261219T1838Z",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "instar dev:claim-check over docs/specs titles and headers with the keywords above. Only cred-isolation-p3d.eli16.md matched (credential-resolution).",
      "locator": "repo:docs/specs/cred-isolation-p3d.eli16.md",
      "matchCount": 1,
      "matches": [
        {
          "ref": "repo:docs/specs/cred-isolation-p3d.eli16.md",
          "decision": "set-aside",
          "reason": "It covers credential isolation between agents. It does not choose where the credential-resolution audit line is written, which this change does."
        }
      ],
      "limit": "Literal keyword match on titles, headers and item text (no-literal-match is not proof of no related work); backed by the reviewers reading the writers and their callers."
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "claim-check lists #3811 and #3796 as open PRs touching src/core/SafeFsExecutor.ts. #4798 (open, queued) sets INSTAR_AUDIT_LOG_DIR per test worker in tests/vitest-setup.ts.",
      "locator": "https://github.com/JKHeadley/instar/pull/4798",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3811",
          "decision": "set-aside",
          "reason": "Doorway scan history retention. It touches SafeFsExecutor for deletes, not the audit folder default."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3796",
          "decision": "set-aside",
          "reason": "Startup job history compaction. It touches SafeFsExecutor for deletes, not the audit folder default."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4798",
          "decision": "set-aside",
          "reason": "Test-only: gives each test worker its own audit folder through an explicit override. This change is the production default when no override is set; an override still wins, so the two compose."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "git log on main b1214450 since 2026-12-12 for the two writer files and for INSTAR_AUDIT_LOG_DIR changes: no commit. Last writer change was #4560 (10 Dec, temp-folder cleanup), outside the lookback and unrelated.",
      "locator": "https://github.com/JKHeadley/instar/commits/main/src/core/SafeGitExecutor.ts",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "evidence": "GET /initiatives (3206 items) searched for the same terms. Matches were feedback about audit-log growth and pruning (feedback-87e83aeb, feedback-ec76abe9, feedback-b4cbbcce), shadow-install git hygiene, and archived SafeGitExecutor verb specs.",
      "locator": "evidence:studio-get-initiatives-20261219T1838Z",
      "matchCount": 3,
      "matches": [
        {
          "ref": "feedback-87e83aeb-46d5-477c-8379-0fcfe9f23b13",
          "decision": "set-aside",
          "reason": "Unbounded growth of audit logs is about retention, not where a line is written."
        },
        {
          "ref": "feedback-ec76abe9-0647-4422-ae6f-73cc80af21bd",
          "decision": "set-aside",
          "reason": "A bloat threshold that flags audit logs; it does not move them."
        },
        {
          "ref": "safe-git-read-surface-hardening",
          "decision": "set-aside",
          "reason": "Archived SafeGitExecutor verb routing; it does not touch the audit folder."
        }
      ],
      "limit": "Literal keyword match on titles, headers and item text (no-literal-match is not proof of no related work); backed by the reviewers reading the writers and their callers."
    }
  }
}
```

## Not covered

- The package check is lexical: it reads the path text after path.resolve and does not follow symlinks. It assumes the home folder is a genuine folder outside the package and that no symlink in the state or home path leads back into the package.
- Lines in the home fallback folder are shared by every agent and process of that user on the machine, and agent-scoped readers (which look under the project's .instar/audit) do not read them. They are kept but may go unread; the existing size-cap rotation is unchanged.
- A set INSTAR_AUDIT_LOG_DIR that points inside the package is still honoured: an explicit folder wins.
- Other writers that build paths from cwd.
- A scoped package such as `@scope/instar`.
- A source checkout, which is not under node_modules and keeps writing as before.
