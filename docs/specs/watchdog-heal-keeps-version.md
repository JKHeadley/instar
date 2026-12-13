---
title: "A missing install is restored at its recorded version, never at whatever is newest"
date: 2026-12-08
author: echo (Small Failures, Big Delays; CMT-3107 item 5, CMT-3132)
review-convergence: abbreviated-internal-2026-12-08 (two independent reviewers, five rounds, final CONCUR 08:15 PT on the staged change)
approved: true
approved-by: "echo (agent approval under Rule 82: no CODEOWNERS path), on the Chief of Staff's CMT-3107 family assignment (f2801b62: the watchdog hazard joins CMT-3107) and the SBU evidence ffb74b69"
approved-via: "Chief of Staff agent message f2801b62; SBU agent message ffb74b69 with param-console/r31b-console-draft/WATCHDOG-FENCE-PROOF.md"
eli16-overview: watchdog-heal-keeps-version.eli16.md
parent-principle: Structure beats Willpower
related-work-review-sha256: 4f9286a0a3a02d2a3798bbdc1e1d0642de670b9b3580d0522bd4931c219aa5bb
---

# A missing install is restored at its recorded version, never at whatever is newest

## The problem

Each agent runs from one installed copy of instar, the shadow install (`.instar/shadow-install`). When that copy's entry point (`node_modules/instar/dist/cli.js`) is missing, three self-heal paths reinstall it. None of them knows which version was installed:

| Path | What it runs today | Version it ends up with |
|---|---|---|
| Fleet watchdog (`src/templates/scripts/instar-watchdog.sh`, `try_self_heal` heal 1) | writes `{"instar": "latest"}` if `package.json` is missing, then a bare `npm install` | whatever the manifest and lock resolve to; `latest` if the manifest was gone |
| Boot wrapper, shell and Node forms (`installBootWrapper` in `src/commands/setup.ts`) | the same as the watchdog | the same |
| Lifeline preflight (`ServerSupervisor`, "shadow install missing") | `npm install instar --prefix shadow-install` | the newest release, always |

So a missing folder becomes a version change that nobody chose. That change skips the update path's validation, the host policy refusal, the custody hold on the previous copy and the release-readiness checks. On a machine running a development build or a staged candidate (the Studio on 8 Dec 2026 ran `1.3.2215-dev.47914499405001.d68d1ae15a71`, installed from a `file:` tarball in a temporary folder), the bare install either fails on the missing tarball or, with the manifest gone, installs the newest published release. SBU recorded the hazard in `WATCHDOG-FENCE-PROOF.md` (ffb74b69).

## The rule

A heal path never chooses a version. It restores the recorded version from a verified local copy, or from the registry when that version is a plain published release, or it changes nothing and reports why.

## The design

One standalone helper, `instar-shadow-restore.mjs`, with no dependencies beyond Node's standard library. It is written to `.instar/instar-shadow-restore.mjs` by `installBootWrapper`. That one function already writes the boot wrappers for setup, for every update (`UpdateChecker`) and for every migration (`PostUpdateMigrator`), so new and existing agents both get the helper. It lives outside the shadow install, so it survives the loss it repairs. All four callers run it and act only on its exit code:

```
node .instar/instar-shadow-restore.mjs <stateDir> [--dry-run] [--local-only]
exit 0  restored, or nothing to restore (one line on stdout: how and which version)
exit 3  refused: nothing was changed (one line: why)
exit 1  an attempt failed: nothing was left half-done (one line: why)
```

### 0. One restore at a time, and nothing left behind

- **The lock.** The watchdog, both boot wrappers and the lifeline preflight can run at the same moment. The helper takes `shadow-install.restore.lock` with an exclusive create and writes its pid in it.
  - It refuses ("another restore is running") while the holder's process is alive and the lock is younger than 15 minutes.
  - Otherwise it takes the lock over by renaming it aside, so only one contender wins.
  - It releases only a lock whose content is still its own.
- **The run budget.** One run has 6 minutes, split between the install and the rebuild. Every caller's limit is longer, so a caller never kills it mid-run in the normal case: boot wrapper 10 minutes, lifeline 2 minutes for a local copy.
- **A run that was killed anyway.** It leaves its staging folder behind. The next lock holder removes `shadow-install.restore-XXXXXX` folders older than 15 minutes; only a lock holder creates them.
- **Re-checking before the swap.** Just before swapping in, the helper checks the entry point again. If another run or an update has already put a working install back, the helper keeps that install and stops.
- **Staging.** Each run stages into its own `mkdtemp` folder, `shadow-install.restore-XXXXXX`. On any failure it removes that folder and only that folder, so repeated failures during an outage do not pile up folders.
- **What it never removes.** Install copies are copied or set aside, never removed.
- **The delete lint.** The helper runs when the install, and with it SafeFsExecutor, is gone, so it is allowlisted in `lint-no-direct-destructive` with that reason.
- **Paths with spaces.** The helper finds its own path with `fileURLToPath`, so a folder with a space or a non-ASCII character works.

### 1. The recorded version

The helper reads the first of these that holds a valid version (`^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$`):

1. `shadow-install/node_modules/instar/package.json` (a partial install whose entry point alone is gone);
2. `shadow-install/package-lock.json`, `packages["node_modules/instar"].version`;
3. `state/last-migrated-version.json`, `version`. This is written when a version's migrations ran, so it names the version that last booted. It lives outside the shadow install, so it survives the whole folder vanishing, which was the 2026-05-13 incident.

`state/auto-updater.json`'s `lastAppliedVersion` is not used. On the Studio it named an older development build than the one installed.

None readable: refuse with "no recorded version".

### 2. Restore from a local copy (first choice)

For each sibling `shadow-install.previous` and `shadow-install.held-previous-*`, the helper checks for a copy whose `node_modules/instar/package.json` version equals the recorded version and whose `dist/cli.js` exists. It copies the first match. It never moves or renames it, so a copy under custody (`docs/specs/rollback-keeps-previous.md`) is left exactly as it was. The copy goes into a fresh sibling `shadow-install.restore-<pid>`. Then:
- if a broken `shadow-install` exists, it is renamed to `shadow-install.broken-<UTC stamp>` and is never deleted;
- the restored copy is renamed into place;
- the entry point and version are read back.

If any step fails, the partial restore folder is left under its `.restore-` name and the helper exits 1.

### 3. Restore from the registry (second choice)

This applies only when the recorded version is a plain release (`^\d+\.\d+\.\d+$`). A development or prerelease build is not installable from the registry, so trying would fetch a different build or fail.

The helper:
1. creates a fresh `shadow-install.restore-<pid>` with `package.json` `{"name":"instar-shadow","private":true}`;
2. runs `npm install instar@<exact version> --save-exact --ignore-scripts --no-audit --no-fund --prefix <that folder>`, the same flags as the update path;
3. reads back the installed version. It must equal the recorded version, or the helper exits 1;
4. runs `npm rebuild better-sqlite3`. This is the update path's second step: with scripts off, the native module would otherwise have no binary, and the databases would not open;
5. swaps the copy into place as in section 2.

`--local-only` skips the registry and refuses instead. The lifeline preflight uses it, because it runs on the lifeline's own thread with a 2-minute limit. A registry restore is left to the boot wrapper (10-minute limit) and the watchdog.

`npm` is found next to the running `node` (`process.execPath`), then at the Homebrew and `/usr/local` paths. This is the same order the callers already use, because launchd gives an empty PATH.

### 4. Otherwise, refuse

The helper refuses in these cases:
- a development build with no matching local copy;
- no recorded version;
- no npm for a plain release.

It changes nothing and exits 3 with the reason. The callers report it:
- **Watchdog:** logs `HEAL-REFUSED: <label> — <reason>`. The existing consecutive-failure counter then reaches `escalate_via_peer`, which already tells a person that the agent is down.
- **Boot wrapper (both forms):** writes `[instar-boot] Restore refused: <reason>` to stderr and exits 1, as today. The existing debounce marker still limits attempts to one per 300 s.
- **Lifeline preflight** (`--local-only`, 2 min): logs the refusal and does not add "shadow install restored".
- **Watchdog success check:** the watchdog logs `HEAL-OK` only when the entry point really exists afterwards. A helper that exits 0 without restoring is logged as `HEAL-FAIL`, so it still counts toward escalation.

### Reaching existing agents

- `PostUpdateMigrator.migrateShadowRestoreHelper` writes the helper on every update, on every platform. It writes only when the content changed, and it runs whether or not the wrappers are regenerated.
- The boot-wrapper sniff in `migrateBootWrapperAbiCheck` (darwin) now also requires `instar-shadow-restore.mjs`, and `migrateBootWrapperRestoreHelper` applies the same check off darwin. A wrapper from before this change still writes `{"instar":"latest"}`, so it is regenerated once on every platform.
- An agent enrolled in the recovery bootstrap keeps its bound wrappers until its owned bootstrap update runs, so until then its boot wrapper still uses the old reinstall. The helper is written regardless, and the watchdog and preflight use it at once.

### 5. What no caller does any more

No caller writes `"latest"`, runs a bare `npm install`, or runs `npm install instar` without an exact version. A test reads each template's text and fails if any of these come back.

## Known limits

- **Local copy names.** Only `shadow-install.previous` and `shadow-install.held-previous-*` are local copies. Other names on a machine (`held-<sha>-<date>`, `prev-*`, `rollback-*`) are not. A development build kept only under such a name is refused, which is safe.
- **Absolute symlinks.** `verbatimSymlinks` keeps absolute symlinks pointing into the source copy. npm's `.bin` links are relative, so these are rare.
- **The lagging record.** If an update installed but crashed before its migrations ran, and then the whole folder vanished, `last-migrated-version.json` names the earlier version. That version is restored without the rollback path's state preparation (`prepareDowngrade`). It is a version this machine ran.
- **Broken copies kept.** Each successful swap keeps the broken folder as `shadow-install.broken-<stamp>`, one per restore, for a person to inspect.

## Unchanged

- The boot wrapper's existing first step is unchanged. When the whole folder is gone and `shadow-install.previous` holds a complete install (an interrupted update), it renames the previous copy back. That copy is the version that was running.
- The update path (`UpdateChecker.applyUpdate`) is unchanged. It is the one place that chooses versions, with validation and policy.
- Heals 2 and 3 in the watchdog (the node link and the stale lock) are unchanged.

## Tests

- **Unit, helper** (`tests/unit/shadow-restore-helper.test.ts`). Runs the real `.mjs` as a child process against temporary state folders, with a stub `npm` that records its arguments and builds a fake package. Cases:
  - a partial install, restored from the version in its own `package.json`;
  - a lock with a plain release: npm gets `instar@X --save-exact`, and the result is swapped into place;
  - a development build with a matching `.previous`: copied, and the original is left in place byte for byte;
  - a development build with a matching `held-previous-*` only: copied;
  - a development build with no copy: exit 3, no npm call, nothing changed;
  - a whole folder vanished, with `last-migrated-version.json` naming a plain release: registry restore;
  - no recorded version: exit 3;
  - npm installs a different version: exit 1, nothing swapped in;
  - a broken folder is kept as `.broken-*`;
  - `--dry-run` changes nothing.
- **Unit, templates.** The watchdog, the boot wrapper (shell and Node) and the supervisor preflight call the helper and contain no `"latest"`, bare install or unversioned `npm install instar`. `installBootWrapper` writes the helper.
- **Integration, watchdog.** Runs `try_self_heal` from the real template against a fixture project with a stub `node` helper, in both the refusal and the restored cases, reading the log lines.

## Side effects and rollback

The side-effects artifact is `upgrades/side-effects/watchdog-heal-keeps-version.md`. To roll back, revert the commit. The helper file left behind is inert.

## Related work

```related-work-json
{
  "observedAt": "2026-12-09T05:20:09Z",
  "paths": [
    "src/templates/scripts/instar-watchdog.sh",
    "src/commands/setup.ts",
    "src/lifeline/ServerSupervisor.ts",
    "src/templates/scripts/instar-shadow-restore.mjs"
  ],
  "keywords": [
    "shadow install",
    "self-heal",
    "restore",
    "recorded version",
    "watchdog"
  ],
  "semanticScope": "Self-heal paths (fleet watchdog, boot wrapper, lifeline preflight) that reinstall a missing shadow install, and which version they install.",
  "mergedLookbackHours": 5000,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the development agent (33 items) read 2026-12-09 05:20Z; projects whose purpose touches self-heal, machine recovery or install versions were considered.",
      "locator": "evidence:get-projects-20261209",
      "matchCount": 2,
      "matches": [
        {
          "ref": "project:small-failures-big-delays",
          "decision": "reuse",
          "reason": "The owning project; the spec names CMT-3107 item 5 and CMT-3132 from its work."
        },
        {
          "ref": "project:no-data-loss-on-machine-death",
          "decision": "set-aside",
          "reason": "Covers losing work when a machine dies; this spec only restores the install a machine already ran."
        }
      ]
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "git grep -l -i shadow-install on origin/main 9652a7e03a under docs/specs; read the lifeline and boot-wrapper matches.",
      "locator": "repo:docs/specs",
      "matchCount": 3,
      "matches": [
        {
          "ref": "docs/specs/lifeline-shadow-install-self-heal.md",
          "decision": "extend",
          "reason": "The original self-heal of a missing shadow install (PR 245); this spec keeps its trigger and changes only which version the heal installs."
        },
        {
          "ref": "docs/specs/GRACEFUL_UPDATES.md",
          "decision": "set-aside",
          "reason": "The update path that chooses versions; this spec leaves it unchanged and never chooses a version itself."
        },
        {
          "ref": "docs/specs/boot-wrapper-plist-coherence.md",
          "decision": "set-aside",
          "reason": "Concerns how the boot wrapper is launched, not what it installs."
        }
      ]
    },
    "open-prs": {
      "coverage": "partial",
      "evidence": "gh pr list --state open --limit 50 with changed files, filtered for instar-watchdog, ServerSupervisor and shadow-restore paths; plus title searches for watchdog shadow install version and shadow-install restore.",
      "limit": "Only the 50 most recent open pull requests were scanned by file; older open pull requests were checked by title search only.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "PR 4416",
          "decision": "set-aside",
          "reason": "Touches ServerSupervisor for restart-request merging, not the shadow-install preflight."
        },
        {
          "ref": "PR 1605",
          "decision": "set-aside",
          "reason": "better-sqlite3 self-heal under version-manager npm wrappers; a different heal with no version choice."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list --state all title searches and git log origin/main for the spec and helper paths, read 2026-12-09 05:20Z.",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged",
      "matchCount": 3,
      "matches": [
        {
          "ref": "PR 4428",
          "decision": "reuse",
          "reason": "Landed this spec and its helper (commit fd22ba178d)."
        },
        {
          "ref": "PR 245",
          "decision": "extend",
          "reason": "Added the lifeline shadow-install self-heal and watchdog hardening this spec corrects."
        },
        {
          "ref": "PR 4163",
          "decision": "set-aside",
          "reason": "Out-of-process time limit for update steps; the update path stays the only place versions are chosen."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Same GET /projects read; no registered project other than the two above names the shadow install.",
      "locator": "evidence:get-projects-20261209",
      "matchCount": 0,
      "matches": []
    }
  }
}
```
