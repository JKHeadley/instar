# Side-Effects Review — Give the paired verifier a trusted parser

**Version / slug:** group-train-parser

**Change class:** correction — corrects: observed: the paired verifier could not check four changed test files before installation on 2026-12-20 — surface: src/localVerify/orchestrator.ts

## What this composition holds

One dependency correction, an installation-local parser loader and regression tests. At 18:52 Pacific the paired worker reported a missing parser while checking four inventoried files. It required ordinary verification. Direct reads confirmed the missing dependency on three installations of 1.3.2293.

## Decision points

The verifier checks the predicted union before either install. It takes the parser from its own dependencies or the same installation's shared dependencies. The first present package must match the expected metadata, fixed entry, locked entry digest and loaded version. Errors reach the existing review decision.

## 1. Over-block

An unconventional layout may fail these checks. The exact pnpm store directory under the same dependency root is allowed. Preserve ordinary verification in that case. Exercise both supported npm layouts and check the staged release.

## 2. Under-block

Trust still depends on the integrity of the installed package and its dependencies. These checks cannot detect an attacker who can replace files in the verifier installation. The candidate cannot nominate a directory.

## 3. Level-of-abstraction fit

Parser selection belongs beside the existing skip and removal checks. The scheduler and booking rules are unchanged.

## 4. Signal vs authority compliance

Under docs/signal-vs-authority.md the parser supplies counts. Existing rules still decide when independent review or ordinary verification is required. There is no new authority to approve a run.

## 5. Interactions

The exact pin is part of the verifier import graph. The npm and pnpm locks move the existing version into production. Ordinary runs retain their checkout-first lookup. A changed verifier fingerprint invalidates older evidence. Recheck the carrier on its own lock and run the full suite.

## 6. External surfaces

Production installs now include TypeScript 5.9.3. No new endpoint, setting, message, background task or data migration is involved.

## 7. Multi-machine posture (Cross-Machine Coherence)

The parser is machine-local by design. Coordinate installation across the coordinator and peers. Check release integrity, loader path, parser version and verifier agreement on each before resuming paired checks.

## Self-action

unbounded-self-action: none. The loader runs only on request.

## 8. Rollback cost

Revert the change and install the previous release across the participating machines. Revalidate work under the restored fingerprint. No stored user data needs repair.

## Seen before

- **Searched:** The parser loader, verifier identity calculation, orchestrator, package manifests, installation checks and saved startup evidence.
- **Found:** An ordinary run can use the installed checkout. The train checks earlier. Ambient package discovery previously made the verifier fingerprint unstable.
- **Differs:** The train reads a fixed version inside the installation. Its code pin changes the fingerprint without depending on a surrounding directory.

## Second-pass review

**Reviewer:** Ladder Operations (non-author)

**Independent read of the artifact: concur**

Operations reviewed all thirteen paths in draft db002c4f on December 20, 2026 (f2b7ec10). The reviewer confirmed the exact version and digest checks and the ordinary fallback. A pnpm store outside this installation lacks a verified trust boundary. The reviewer agreed to keep that compatibility limit. The changed-lock screen and production installation proof are required before issue.
