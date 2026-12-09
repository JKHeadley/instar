---
title: "The worktree reaper archives untracked files in the agent state folder instead of keeping the whole checkout"
slug: "reaper-archive-untracked-state-files"
author: "echo (disk steward, topic 154633)"
tier: 2
parent-principle: "Capacity Safety — No Unbounded Self-Action (Bounded Blast Radius)"
parent-principle-fit: "The agent worktree reaper exists to reclaim stale checkouts, but on the Studio it keeps 295 checkouts as 'uncommitted-changes'. Some are dirty only because tools left untracked files under .instar/. This spec lets those files be archived and verified, then reaped, without loosening anything else. Honest yield (round-1 review, re-measured): about 4 to 7 GiB on the Studio, because 230 of 453 checkouts are also kept for ignored folders (.vitest, logs, .instar/state, a real node_modules) this spec does not touch; those are the Chief of Staff's named second car (message fadbd131) and PR 3493's rule."
eli16-overview: "docs/specs/reaper-archive-untracked-state-files.eli16.md"
amends: "docs/specs/worktree-reaper-untracked-blindspot.md, docs/specs/reaper-generated-files-regenerable.md"
lessons-engaged: "P4 (unit tests only, wiring test added), P19 (archive-keep-put-back loop braked by the cumulative cap and the 20-per-pass limit), P20 (the journal names its checkout by folder identity, not path), L12 (raw link, chmod and rename calls are non-destructive; every unlink goes through SafeFsExecutor)"
review-convergence: "2026-12-08T19:10:42.548Z"
review-iterations: 4
review-completed-at: "2026-12-08T19:10:42.548Z"
review-report: "docs/specs/reports/reaper-archive-untracked-state-files-convergence.md"
related-work-review-sha256: e892fa53a971b7561a47c06fe2ded8e24e5b8e373d946624fb794b14f5f5f8f4
cross-model-review: "codex-cli:gpt-6.2-astra (degraded: timeout)"
cross-model-review-reason: "three attempts timed out; codex exec stdin hang tracked as CMT-3104"
single-run-completable: true
frontloaded-decisions: 9
cheap-to-change-tags: 0
contested-then-cleared: 8
approved: true
approved-by: "echo (disk steward), 2026-12-08 11:11 PT: own converged spec, after reading the convergence report; amends neither the constitution nor a CODEOWNERS path (instar-dev Phase 0)"
---

# The worktree reaper archives untracked files in the agent state folder

## Problem statement

`AgentWorktreeReaper` keeps a worktree when `isClean` is false (`src/monitoring/agentWorktreeGit.ts`, `isClean`). Today an untracked file counts as work unless it is a commit-gate record (`isGateRecordPath`). That rule comes from `worktree-reaper-untracked-blindspot`: even a marker name may hold unique bytes. `reaper-generated-files-regenerable` (Nov 19) kept the rule but added a verified archive step for a closed list of ignored generated files.

Measured on the Studio, 2026-12-08 06:10 PT (`GET /worktrees/agent-reaper`), 423 worktrees:

| verdict reason | count |
|---|---|
| uncommitted-changes | 295 |
| detached-or-unknown-branch | 76 |
| in-use | 42 |
| unmerged | 9 |
| reap-eligible | 1 |

In a random sample of 30 of the 295, 12 had changes only under `.instar/`, and every one of those was untracked except five tracked trace edits or deletions. The untracked files were:
- run logs (`.instar/repaired-parent-full.log`, `.instar/reconcile-fixes-unit.log`);
- reports from jobs (`.instar/reports/held-replies-unseen/…`, 49 files);
- verification output (`.instar/n79-verification/full-gate-correction/…`, 16 files);
- PR bodies and patches written to a file before a `gh` call (`.instar/pr3387-body.md`, `.instar/pr3644-description-*.{md,json,txt}`);
- a design preview (`.instar/preview/plan-dialog.html`).

Some are machine output and some were written by an agent by hand, so **ignoring** them would lose bytes.

**What this spec frees, honestly.** A first estimate of about 50 GiB was wrong: it counted only `git status` lines. `isClean` also keeps a checkout for ignored entries it classifies as work. Counted on the Studio at 06:48 PT, 230 of 453 checkouts hold at least one of `.vitest/` (40), `logs/` (111), `.instar/state/` (85) or a real `node_modules` (92). The round-1 lessons-aware review sampled 120 checkouts: 8 were dirty only through untracked `.instar/` files, and about 3 to 5 of those clear the ignored check too, before the merged and idle checks. So this spec frees an estimated 4 to 7 GiB (an order of magnitude from a small sample, not a measurement). The Chief of Staff chose to land it as scoped (message fadbd131, 06:49 PT): the ignored `.instar/state/`, `logs/` and `.vitest/` folders get a second car, and real `node_modules` belongs to PR 3493's rule, whose removal is off. The post-install check below measures the real gain.

## Proposed design

An untracked file under `.instar/` is handled exactly like an untracked gate record: `preserveGateRecords` copies it into the existing per-worktree archive (`<agent home>/.instar/instar-dev-decisions-archive/<worktree>/<relative path>`), verifies the copy by sha256, then unlinks the original. The checkout is then removed: on a live machine by the out-of-process reclaim child (rename into `.trash/`, then delete), or in process by a non-forced `git worktree remove`. Everything the Nov 19 archive step guarantees applies, tightened here:
- copies stream in bounded memory, are verified, and are linked into place with no overwrite: an archived file is never replaced (identical bytes are reused; different bytes take a hash suffix, then a counter);
- the source is opened without following a link at its last name (the folders above it are checked by the link walk; a same-user window between that walk and the open is an accepted residual, like the rename window below); every new copy is owner-only (0600), an identical older copy reused is tightened to 0600, and new archive folders are owner-only (0700), so the archive is never more readable than the checkout; on a volume without hard links the copy is placed with an exclusive copy and verified again;
- a mismatched copy is unlinked and the checkout is kept;
- the archive's volume must have room;
- the final re-check before removal fails on any new untracked file;
- the archive is never pruned.

A file qualifies (`isUntrackedStateResidue`) only when ALL hold:
1. git reports it untracked (`?? `). Tracked edits, deletions, renames and staged files stay work.
2. Its path starts with `.instar/`, has no empty, `.` or `..` segment, and is not a quoted path (git quotes unusual names; those stay work).
3. It is a regular file, and every folder on its way from the checkout is a real folder (`isPlainFileInCheckout`; a link anywhere means work).
4. Its name is not credential-shaped (`isSecretShapedStatePath`): not a key-material path from `src/core/keyMaterialPaths.ts` (including `config.json`, `identity.json`, `machine/`), not under a `secrets/`, `machine/` or `credentials/` folder, and not a name like `.env*`, `.npmrc`, `.netrc`, `*.key`, `*.pem`, `*.p8`, `*.keystore`, `*.jks`, `*.kdbx`, `*.ppk`, `id_rsa`/`id_ecdsa`, or any name containing token, secret, credential, password, cookie or storage-state. This is a name guard used only in the keeping direction: a secret pasted inside an ordinary file (a PR body, a log) is still archived, owner-only and never synced. A secret is never copied into the permanent archive; it keeps the checkout.
5. It has not changed in the last 30 minutes (`UNTRACKED_STATE_QUIET_MS`), by the later of its modification and change times (a copy tool can set an old modification time, but not the change time). A recently written file may have a writer the process scans cannot see.
6. No file tracked at `HEAD` shares its first folder under `.instar/` (a file directly inside `.instar/` has no such folder and qualifies: most of the measured residue is there, run logs and PR bodies; it is archived byte for byte like everything else). `git ls-tree HEAD -- .instar/` lists those names; on the instar repo today they are `hooks`, `scripts`, `plans`, `w24`, `w27`, `instar-dev-decisions` and `instar-dev-traces`, plus single tracked files. So a new, uncommitted hook in `.instar/hooks/` stays work, and so does a hand-named file in the decisions folder. The comparison ignores case, because the Mac's disk does. If that listing cannot be read, no state file qualifies.

**Departure from the closed list.** `reaper-generated-files-regenerable` admits an ignored path only by a named writer and a measurement. This spec deliberately adds an open, structural class instead (any untracked file under `.instar/` meeting rules 1-6), because the writers are many ad-hoc tools and sessions. It is safe only because nothing in the class is ever deleted without a verified archive copy, and rules 1-6 keep source work out.

**Before each unlink.** Immediately before its own unlink, each untracked file's path is checked again for links, the file is re-hashed, and its archive copy on disk is re-hashed; any difference refuses the step, and any failure during the unlinks or the later residue archive puts back the state files already removed (a log appended after its copy keeps its new bytes). The fresh working-folder and command-line process scans run before the archive step as well as after it.

**Right before the rename.** In the reclaim child, the fresh merged read (a network call) and the lock check sit between the archive step and the rename into trash. The final re-check (residue listing and hashes, plus both process scans) runs again after them, immediately before the rename (`recheckPrepared`), so a file appended or created in that window keeps the checkout. A write in the remaining instant between this re-check and the rename is the residual window; it is the same window the Nov 19 archive step accepted for ignored residue.

**Put back on keep.** If the checkout is kept after the archive step, its state files are copied back from their verified archive copies (`restoreRemovedState`). The causes are: the final re-check, a process scan, a failed `git worktree remove`, or, in the out-of-process reclaim child, a fresh unmerged reading, a lock, or any error before the rename. The reclaim child reaches this through the `restorePrepared` dependency. Put-back writes each file at its exact original path, never through a link, and skips a file that reappeared meanwhile (the archived version stays in the archive). File times are not restored; only the mode is.

**Put back after a crash.** Before its first unlink, the archive step writes a put-back journal (`.reaper-pending-putback.json`, owner-only, written to a fresh exclusive temp name, fsynced, renamed, and its folder fsynced) into the checkout's archive folder, listing every state file it will remove (path, archive copy, hash, and mode as plain permission bits). A checkout with state files to archive whose archive folder still holds a kept journal is not archived again: `isClean` reports it as `putback-journal-kept` (its own keep reason, not counted reclaimable), so an unfinished put-back is never written over. A journal whose checkout path now holds a different folder (removed by hand and re-created) is retired to a timestamped `.reaper-retired-putback.<ms>.json` beside its archive copies, so it cannot block the new folder; nothing is deleted. A process killed at any point after that, mid-unlink or before the rename, leaves the journal behind. Every pass reads every journal first: the reclaim child before its trash phase, and the in-process reaper at the start of every pass, dry run included. A journal is acted on only when it is exactly what this code writes: its folder names its checkout, the checkout sits directly under the worktrees folder and is the same folder (inode) the journal was written for, every path is a state path that is not credential-named, every archive copy is a plain file inside that checkout's own archive folder, modes carry no special bits, and sizes are within the cap; anything else is reported and kept, never acted on. If the checkout still sits at its path, the files are copied back from their verified copies (existing files are left alone); the journal is then cleared and the run records a `kept` row (`recoverPutBackJournals`, `recoverUnfinishedPutBacks`). The journal is also cleared on every normal end: after the rename into trash, after a keep with its files put back, and after an in-process removal. The `archived` row additionally lists the removed files, as an audit record of what went where.

**Finding archived files.** An agent asked where a file from a removed checkout went is told by a new awareness entry (`src/data/awareness/reaper-archived-state-files.md`): look in `.instar/instar-dev-decisions-archive/<checkout folder name>/<same path>`. The reclaim child's `archived` row records each file's archive path.

**Size cap.** When the qualifying untracked state files of one checkout total more than `UNTRACKED_STATE_ARCHIVE_MAX_BYTES` (256 MiB), `isClean` reports the checkout dirty, with its own report reason `state-over-archive-cap` (never shown as real uncommitted work), and the archive step refuses before copying anything. The cap is also cumulative: the bytes already in that checkout's archive folder plus the new state files must stay within it, so a checkout that is archived, kept, and archived again on later passes cannot grow its never-pruned archive folder without limit. Files whose identical copy is already at their archive place are reused, so they do not count twice. `isClean` makes the same cumulative check, so an over-cap checkout is reported as `state-over-archive-cap` instead of failing its removal on every pass; an unreadable archive folder also counts as over the cap (kept). The 50-name limit on hash-suffixed copies of one path throws, which keeps the checkout. Blocking a reap by stuffing files is not a new surface: any untracked file outside `.instar/` already keeps a checkout. Per run the worst case is `maxReapsPerPass` (20) times the cap copied, all on the same volume the checkouts are freed from.

Order inside `preserveGateRecords` is unchanged: every untracked archivable file (gate record or state file) is archived and verified first, then unlinked, then the ignored residue is archived.

## Decision points touched

- Whether an untracked file under `.instar/` is archived residue or work (`isUntrackedStateResidue`) — invariant; basis: irreversible-consequence; evidence: the verdict gates a non-forced `git worktree remove` that cannot be undone, so each rule is a structural fact (git status code, file type, tracked folder at HEAD) and every unknown resolves to work.
- Archive, not ignore — invariant; basis: irreversible-consequence; evidence: the Studio sample of 2026-12-08 includes hand-written PR bodies and verification records under `.instar/`, so ignoring them would delete unique bytes.
- Tracked edits, deletions and staged files stay work — invariant; basis: external-constraint; evidence: the source-tree guard refuses `git restore` inside agent worktrees, so a tracked change cannot be put back after archiving, and a non-forced remove refuses a modified tree.
- An untracked file beside tracked source in its first `.instar/` folder stays work — invariant; basis: irreversible-consequence; evidence: `.instar/hooks/` and `.instar/scripts/` hold shipped source at HEAD, so a new file there is likely unfinished work and archiving it would hide it from its author.
- The cumulative 256 MiB cap per checkout's archive folder (`UNTRACKED_STATE_ARCHIVE_MAX_BYTES`) — invariant; basis: irreversible-consequence; evidence: the archive is never pruned (Archiving May Never Mean Deleting), and a checkout kept after its archive step is archived again on the next pass (round-1 review A1: a growing log gains a new hash-suffixed copy each pass), so without a cumulative bound one looping checkout grows a permanent folder without limit; the largest residue-only checkout in the 2026-12-08 sample holds under 5 MiB, so the cap is about fifty times the observed maximum. Counterexample accepted (round-1 review F2): a merged checkout with 300 MiB of logs is kept and costs more disk than archiving would; it is reported as `state-over-archive-cap` so the Disk Steward can move it by hand.
- Credential-shaped state files keep the checkout — invariant; basis: irreversible-consequence; evidence: the archive is permanent and nothing may prune it, so a copied secret would outlive its checkout for good (round-1 review S2); the names come from the existing key-material list plus common credential names.
- A 30-minute quiet period on state files (`UNTRACKED_STATE_QUIET_MS`) — invariant; basis: irreversible-consequence; evidence: the process scans see only working folders and command lines, so a detached writer is invisible to them, and a removed checkout loses every byte written after the last re-check; 30 minutes is a judgment default, not a measured write interval: it is longer than a single test or publication run observed in this work. Residual accepted: a writer that is quiet longer than 30 minutes and holds an open handle from a process that neither works in nor names the checkout would lose later appends. Counterexample: a file touched by a periodic job keeps the checkout one more pass, which only delays reclaim.
- Re-hash before each unlink, and put back on any later keep — invariant; basis: irreversible-consequence; evidence: a log appended after its copy would otherwise lose the appended bytes, and a kept checkout would otherwise be missing files its author expects.

## Frontloaded Decisions

- Archive rather than ignore: decided before the build and told to the Chief of Staff (message 91a4044b, 2026-12-08 06:13 PT), who had asked for the repair (message 001b7b35).
- Files directly inside `.instar/` qualify: decided after the second-pass review (finding 3), because most measured residue is there and the archive keeps every byte.
- The cap value: decided as 256 MiB from the sample, above; made cumulative per archive folder after round-1 review.
- Narrow scope now, ignored folders in a second car: the Chief of Staff's decision (message fadbd131, 06:49 PT).
- Put back on keep, and after a crash through a journal written before the first unlink: decided in the second-pass review, round-1 review (I1) and the round-2 constitution check.
- Reuse the existing decisions-archive folder for state files rather than a new store: one archive, one never-prune rule, one place to look.
- No total bound or pruning for the archive beyond the per-checkout cap: pruning is forbidden (Archiving May Never Mean Deleting); the volume's free space is already checked before each copy, and archive size is reported as `archiveBytes`.
- The off path is the reaper's existing `dryRun` switch, re-read by the reclaim child before each item; no new switch. A dry-run pass still finishes any put-back a killed removal left, so switching off never strands files.
- PR 3493 (real node_modules) is rebased by this same author as the next reaper car (Chief of Staff, messages 69d6b533 and 508220df); its rename-back keep path is wired to `restorePrepared` and `clearPrepared` in that rebase, which is on that car's completion list.

## Open questions

*(none)*

## Related work

```related-work-json
{
  "observedAt": "2026-12-08T14:43:00Z",
  "paths": [
    "src/monitoring/agentWorktreeGit.ts",
    "src/monitoring/agentWorktreeReclaimMain.ts",
    "src/monitoring/AgentWorktreeReaper.ts"
  ],
  "keywords": [
    "reaper",
    "residue",
    "untracked",
    "worktree"
  ],
  "mergedLookbackHours": 336,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio agent server at 06:43 PT: 1 project returned, none about the worktree reaper or disk",
      "locator": "evidence:GET-/projects-studio-20261208T1443Z",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "checked",
      "evidence": "instar dev:claim-check src/monitoring/agentWorktreeGit.ts --keywords reaper residue untracked (06:13 PT) listed reaper specs; the two this spec amends are worktree-reaper-untracked-blindspot and reaper-generated-files-regenerable, both converged and merged",
      "locator": "repo:docs/specs/reaper-generated-files-regenerable.md",
      "matchCount": 2,
      "matches": [
        {
          "ref": "repo:docs/specs/worktree-reaper-untracked-blindspot.md",
          "decision": "extend",
          "reason": "Its rule (untracked files are work) stands except for the class this spec archives with verification first."
        },
        {
          "ref": "repo:docs/specs/reaper-generated-files-regenerable.md",
          "decision": "reuse",
          "reason": "Its verified archive, re-check and free-space floor are reused unchanged for the new class."
        }
      ]
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "gh pr list JKHeadley/instar open, search reaper/worktree in title: 3 open; 2 touch the reaper files",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3452",
          "decision": "set-aside",
          "reason": "Releases stale topic-worktree locks and measures reclaim read-only; different class of keep (locks); last updated 2026-12-06; touches agentWorktreeGit.ts. Obligation on whichever lands second: it adds .instar/worktrees as a second checkout folder, and archive folders are keyed by the checkout's folder name, so same-named checkouts in the two folders share one archive folder; the no-overwrite rule keeps both sets of bytes, but the cumulative cap is then shared."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3493",
          "decision": "set-aside",
          "reason": "Recognises a lockfile-rebuildable node_modules with removal off; different class (real node_modules, not untracked state files); last updated 2026-11-19; overlaps three reaper files. Obligation carried by this author: the Chief of Staff assigned the #3493 rebase to the disk steward as the next car (messages 69d6b533, 508220df); its rename-back keep path must call restorePrepared and clearPrepared, and that wiring is on that car's completion list. The Chief of Staff named this rule as where the largest reclaim is (message fadbd131)."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "gh pr list merged since 2026-11-24 matching reaper: #4075 (test duplicate key), #3867 (async bounded reads), #4076 (tick-health test); none changes the dirty or archive rules",
      "locator": "https://github.com/JKHeadley/instar/pulls?q=is%3Amerged+reaper",
      "matchCount": 0,
      "matches": []
    },
    "project-registry": {
      "coverage": "partial",
      "limit": "Only the Studio's registry was read; other machines' registries were not queried.",
      "evidence": "GET /projects on the Studio returned no reaper or disk project; the disk work is tracked by the Disk Steward handoffs, not a registered project",
      "locator": "evidence:GET-/projects-studio-20261208T1443Z",
      "matchCount": 0,
      "matches": []
    }
  }
}
```

## Maturation plan

- **test-agent-live:** a throwaway agent home with real `git worktree`s covering these cases:
  - merged, holding only untracked `.instar/` logs: archived, verified, removed;
  - the same, with a file changed in the last 30 minutes, or with a credential-shaped name: kept;
  - over the archive cap: kept as `state-over-archive-cap`;
  - removal killed after the first unlink: the next pass puts the files back and clears the journal;
  - a kept journal: kept as `putback-journal-kept`.

  This runs once with removal enabled, on the throwaway only.
- **dev-agent-live:** on Echo after install, first in dry-run. Read `GET /worktrees/agent-reaper` on the Studio and record the eligible count and the projected reclaim, then measure live removal by a df reading before and after, on the machines where the reaper is already switched to live.
- **fleet:** reaches every agent in its existing reaper state. The reaper ships off and dry-run fleet-wide, so removal happens only where an operator already switched it to live, under the existing `monitoring.agentWorktreeReaper` ladder.
- **graduation criterion:** a maturation-board judgment weighing the Studio's measured reclaim, zero lost state files (each archived file is present in the archive), and the throwaway rung.
- **dark-window:** if the Studio reading has not been taken by 2026-12-15, the board entry records why and a new date.
- **ladder:** monitoring.agentWorktreeReaper

## Multi-machine posture

Two surfaces, declared separately.

1. The reclaim action.
machine-local-justification: hardware-bound-resource
Each machine reaps the checkouts that physically sit on its own disk (`.worktrees/` under that machine's agent home); a checkout exists on exactly one machine, so there is nothing to replicate or merge. No user-facing notice, no generated URL. `GET /worktrees/agent-reaper` keeps its existing per-machine scope and gains the `state-over-archive-cap` reason.

2. The archive (`.instar/instar-dev-decisions-archive/`). This is the existing surface the Nov 19 spec declared, and it keeps that declaration: machine-local, excluded from state sync by its own `.gitignore` (`*`), not in the backup set. This spec adds an open class of files to it, so survivability is stated honestly: the bytes were single-copy and unpushed inside the checkout before, and they are single-copy in the archive after. Nothing is less survivable than before, and machine-death coverage of the archive is not provided. Exposure is no wider than the checkout's: copies are owner-only, credential-named files never enter (secrets inside ordinary files may), and the dashboard file viewer already never serves `.worktrees/` contents for editing; the archive sits under `.instar/` beside other state.

## Rollback

The off path is the reaper's existing switch: setting `monitoring.agentWorktreeReaper.dryRun` to true stops removal, and the reclaim child re-reads the on-disk config before each item, so it takes effect within the current run. The code back-out is a revert. Archived files stay in the archive folder and can be copied back by hand. No config, migration or state change.

Rollout: the reaper ships off fleet-wide (`enabled: false, dryRun: true`, ladder entry `monitoring.agentWorktreeReaper`, risk sensitive), so this reaches only machines an operator already switched to live. On the Studio, which is live at 20 reaps per pass, the first pass after install is checked: re-read `GET /worktrees/agent-reaper`, record the eligible count, the removed count and `archiveBytes` before and after, and the df change. Any surprise sets `dryRun: true` first and is investigated after.

## Tests

`tests/unit/agent-worktree-reaper-untracked-state.test.ts` covers both sides of every rule:
- clean only with qualifying files;
- dirty for a file beside tracked source;
- dirty for a hand-named file in the decisions folder;
- dirty for a tracked edit and for a tracked deletion;
- dirty for a file outside `.instar/`;
- dirty for a link, and for a file under a linked folder;
- dirty when the tracked layout is unreadable;
- byte-for-byte archive, then removal;
- cap refusal with nothing touched;
- a late file caught by the final re-check;
- a tracked edit refused before any change;
- a direct child of `.instar/` qualifies;
- the cap in `isClean`, at the limit and one byte over;
- a gate record and state files together;
- an append between copy and unlink refused, with the new bytes kept;
- a process present before the archive step: nothing touched;
- a process appearing after the archive step: checkout kept, state files put back;
- an ignored-residue archive failure after the unlink: state files put back;
- a failed `git worktree remove`: checkout kept, state files put back;
- `restorePrepared` (the reclaim child's keep path): files put back with their permission bits, and a second call does nothing;
- the quiet period: a recently changed file keeps the checkout, the same file older does not;
- credential-shaped files keep the checkout (key-material paths, `.env`, `*.pem`, `token*`, `secrets/`, `machine/`);
- a differently-cased name for a tracked first folder keeps the checkout;
- an untracked file outside `.instar/` is dirty without reading the tracked layout;
- archive copies are 0600 in 0700 folders;
- an archived file is never replaced: a taken name gets a new name, and both survive;
- a folder swapped for a link between copy and unlink is refused, and the file outside is untouched;
- an archive copy overwritten before the unlink is refused, with the original kept;
- the cap is cumulative across attempts;
- `recheckPrepared` throws on a file created after the fresh merged read;
- `recoverUnfinishedPutBacks`: a run killed after the archive step has its files put back from the journal by the next run, once; a journal whose checkout was already renamed away is cleared with nothing written;
- the over-cap checkout is reported as `state-over-archive-cap`.

The existing `agent-worktree-reaper-generated-files` and `agent-worktree-reaper` suites must stay green.
