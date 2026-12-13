# Convergence Report — Dangerous-command guard fails closed

related-work-review-sha256: 964258ac2a6ed9a9bc9a94565ec411c9f1f78edbc0cc461c0fa93e7f397a352d

## Cross-model review: codex-cli:gpt-6.2-astra (RAN, 13 rounds plus a second-pass round; rounds 1–12 "serious issues", round 13 precision findings only)

Gemini was not available as a second family on this host during these rounds, so the cross-model pass is one family (GPT).

## ELI10 Overview

Every Instar agent runs a small safety check before each shell command. It stops commands that could destroy things, and
it stops an agent from merging a pull request whose tests are red. A sweep on 7 December found that this check let
commands through in exactly the cases where it could not tell what was going on: when its input was unreadable, when the
safety level was an odd value, when level 2 approved before the later checks ran, and when the merge check could not read
a pull request's test results. In each of those cases it said "fine" instead of "stop".

This change makes it say "stop" whenever it cannot check. It also tightens the merge rules so a red-test merge cannot slip
past by naming no repository, adding `--admin`, or hiding the merge after `;` or `&&`. The cost is that a few harmless
commands that merely mention merging are refused and have to be rephrased; the report lists the known ones.

## Original vs Converged

- Original (round 1): fail closed on unreadable input and odd safety levels, move the level-2 approval to the end, and make
  the merge gate refuse when checks cannot be read.
- Converged (round 13): the same, plus a precise rule for which merge commands are checked (any `gh` merge, through
  aliases, extensions, `xargs`, `env` and wrappers); `--admin` always refused; the repository always named and verified;
  quoted operators refused in gh-and-merge commands; a single quote-aware heredoc scan so text that only mentions merging
  (commit messages, notes) passes when it can only ever be printed; a four-second lookup deadline inside the five-second
  hook budget; and a decision record line for every admit and refusal.

## Iteration Summary

| Round | Cross-model (GPT) | Standards-Conformance Gate | Code or spec change |
|---|---|---|---|
| 1 | serious issues (4 design) | ran (8 flags) | v3d: unlisted wrappers refused |
| 2 | serious issues | ran (11 flags) | v3e–v3h |
| 3 | serious issues | ran (9 flags) | v3k: `--admin` refusal restored (Identity 35f748c5); heredoc allowlist |
| 4 | serious issues | ran (11 flags) | v3l: single-command heredoc rule, xargs, gh alias and extension |
| 5 | serious issues | ran (8 flags) | v3m–v3o: quoted marker must be the whole word; residual race documented |
| 6 | serious issues | ran (11 flags) | v3q: nameless-event compatibility restored |
| 7 | serious issues | ran (12 flags) | v3q cleared by Identity (d0ff03ff) |
| 8 | serious issues (header-quote bypass, executable) | ran (11 flags) | v3r |
| 9 | serious issues (3 executable holes in v3r) | not run: fast fix rounds on executable holes; gate run again at close | v3s: heredoc exemption as a whole-input template |
| 10 | serious issues (quoted `;` hid `--admin`) | not run: same reason | v3t: quoted operators refused in gh-and-merge commands; own bash probe clean |
| 11 | serious issues | not run: same reason | v3u |
| 12 | serious issues (capture of a heredoc body by a later pipe or eval) | not run: same reason | v3u: no body is data when the rest of the command can capture it |
| 13 | precision findings only (two over-blocks, no admission) | ran (10 flags) | side-effects line recording the two accepted over-blocks |
| 14 | second-pass reviewer subagent (Phase 5): a quote inside a `#` comment hid a later merge (executable, reproduced) | not run: one-rule fix; the spec text changed by one bullet | shell comments refused in gh-and-merge commands, both copies; 6 cases added |

Every executable finding from rounds 8–12 was reproduced against the guard, fixed in all three shipped copies, and added
to the smoke set (242 cases at v3u; 0 of 139 in the differential run against v3t). Mini screen seq222 on tree 415c7e44:
unit 356/356, GREEN. Earlier broad screen seq211 (v3q): unit 1575/1575, integration 70/70, e2e 328/328.

## Closing gate flags (round 13, signal only) and dispositions

Nine of the ten were raised in earlier rounds and weighed there; one (Occam's Razor) is new.

- **Signal vs. Authority** — accepted. The guard is an authority by design: a pre-command hook whose only job is to refuse.
  Its refusals are bounded to commands it cannot verify on the merge surface, which is where the fleet outage came from.
  The over-block is a rephrase, never lost work.
- **Judgment Within Floors** — accepted. The host, selector and heredoc allowlists are the deterministic floor; the
  decision points are classified `invariant` in the spec with the reason.
- **Framework-Agnostic** — accepted. Four seconds keeps the lookup inside Codex's five-second hook limit; a slow lookup
  refuses, and `--auto` (GitHub waits for the checks) remains the path.
- **A Safeguard Must Leave a Benefit** — accepted. Differing `command` and `cmd` strings are ambiguous input; refusing
  keeps an attacker from showing one and running the other.
- **Verify the State, Not Its Symbol** — accepted as a known limit of the graduation criterion. An admission is only
  possible after the guard itself read every check as passing for the named repository and pull request; the rows count
  how often that path ran, not whether it is safe. Each refusal is matched to its transcript.
- **A Refusal Stays a Refusal** — accepted. The refusal is returned even when the record append fails, because the refusal
  is the safety outcome and must never depend on a log write; the record failure is reported on stderr.
- **Remove What Demands Attention** — accepted residual. The three copies (migrator, init, template) already exist in the
  product; this change fixes all three identically and the smoke set runs against each. Collapsing them to one source is
  a separate refactor.
- **Occam's Razor** (new; simplestRobustRoute stated here, as the standard asks for in prose) — the simplest robust route
  considered was "refuse every direct `gh pr merge` except `--auto`". It was rejected because agents legitimately write
  text that mentions merging (commit messages, notes, reports) far more often than they merge, and refusing all of it
  would turn every such command into an interruption. The heredoc scan exists only so that text which can only be printed
  passes; every other shape still refuses. The existing guarded merge route (`safe-merge.sh`) stays the recommended path,
  and the guard is what stops a direct merge that bypasses it.
- **Maturation Path** — accepted. This corrects an always-on guard that every agent already runs; a dark window would leave
  the let-through live (User-Facing Fixes Ship Live). The graduation criterion is in the spec.
- **Security Fixes Keep the Experience Whole** — accepted. Each refused shape has a stated alternative (rephrase, split, a
  file, `--auto` or `safe-merge.sh`); nothing a person needs becomes impossible.

## Experience fit

The person this serves is the operator, whose stated outcome is that a red-test merge never reaches main and that the
agents keep moving. Contrasting cases: before, an agent could merge a red pull request by adding `--admin` or chaining the
merge after another command; after, that is refused with a plain reason. Before, an agent writing a commit message that
mentions merging was never interrupted; after, it is not interrupted when the text can only be printed, and is asked to
rephrase in the two known over-block shapes. No approval is added and no new question reaches the operator. Evidence
limit: the over-block rate on real agent traffic is not yet measured; the graduation criterion measures it.

## Convergence verdict

Converged after 14 rounds. Round 13's external review returned only two precision findings (harmless commands refused).
The Phase-5 second-pass reviewer then found one executable hole (a quote inside a shell comment); it is fixed and its
shapes are in the tests, and the fix goes back to the reviewer and to Identity before the commit. Both are recorded in the side-effects review as accepted
over-blocks. No open questions remain.
