# Convergence report: the server's own Claude calls (internal-call pool login)

Spec: `docs/specs/internal-call-pool-login.md` (v15). Plain version:
`docs/specs/internal-call-pool-login.eli16.md`. Reviewed 3 Dec 2026 by echo (Subscription Management).

> **Honest banner.** The review used all six rounds Tier 2 allows. Every round found design issues,
> and every one was fixed in the spec. The round-6 fixes were made at the cap and were **not
> reviewed again**. The outside GPT reviewer (codex-cli, gpt-6.2-astra) said "serious issues" in all
> six rounds; each of its design points was folded. The Gemini reviewer failed with an error in all
> six rounds, so the outside review rests on one model family. Rounds 2 to 6 combined some internal
> lenses into one reviewer (listed per round below) rather than running six separate reviewers.

## In plain words

When a long conversation is folded into a summary, a check called FoldAudit asks Claude whether the
summary kept what mattered. That check, and the server's other small Claude calls, sign in with the
machine's default login, which nobody looks after. On the M5 it quietly expired and one gate failed
1,101 of 1,194 calls in a week while all nine pool logins worked.

The spec fixes this in three pieces:
- **A:** the prompt goes through the program's input, not its command line.
- **B:** these calls get only a short, named list of settings, with no keys or tokens inherited.
- **C:** FoldAudit, first, gets its login from the account pool, which repairs a dead login before
  anyone is told.

There is no paid key anywhere, and the call never falls back silently. The rollout is staged: on
for development agents first, and for everyone only once the status page shows it working.

## What review changed (by round)

| Round | Reviewers | Design findings | Main changes |
|---|---|---|---|
| 1 | security, scalability, adversarial, integration, decision-completeness, lessons-aware; codex; gate (3 flags) | ~20 | "none" means the child is never started; hardened launch with no tools; private-symbol marker; pool picker reused; poller does the marking |
| 2 | security+adversarial, integration+scalability, decision-completeness, lessons-aware; codex; gate (6) | ~12 | no setting sources and hooks off, proven by a real-CLI test; PR C builds its own environment; cooldown then pool re-read; typed `no-judge` path; on-disk readback |
| 3 | same four; codex; gate (5) | 13 | provider's own alarm gated; fenced top-level named account; `RateLimitError` kept; breaker-neutral errors; per-input isolation test; base-URL notice on every agent |
| 4 | same four; codex; gate (7) | 9 | pool re-read only (the expired-login observer marks on an inconclusive check); own lock reader on ordinary agents; state-neutral breaker release; usage limits handled apart from auth failures; metered-key claim scoped to what PRs B and C close |
| 5 | sec+adv+int+scale, decision+lessons; codex; gate (5) | 4 | staged default through `resolveDevAgentGate`; configured-key failures go to key health; elapsed-time trigger for the no-account notice; unsafe-home check per input |
| 6 | all six lenses combined; codex; gate (7) | 6 | `ClaudeKeyHealth.noteCallOutcome` (not `handle`) and its alarm never skipped; dev-gated feature entry; failed isolation ships with no launch branch; exhaustion needs a completed read; failures tracked per account; probe exemption |

Standards-Conformance Gate: ran every round (3, 6, 5, 7, 5, 7 flags). Each round's flags were
folded or are listed below. Related work: see the digest line below. The Studio's project registry
could not be read on 3 Dec (the Studio was unreachable from the Laptop for searches).

## After the cap: the Chief's read and Identity's answer

Two inputs arrived after round 6 and were folded into v13 without another round. Neither is a new
design: one is a decision the spec had already planned for, the other is clarifications.
- **Identity a8b33425 (via the Chief 311ea018): yes.** FoldProbe question generation and FoldGrade
  grading join FoldAudit in PR C, on the same locked-down, subscription-only launch. They take the
  same marker, and the marker lint now allows those two files. A whole-fold test on a pool-only agent
  covers both probe steps and the refusal when no account is eligible. **Date effect: +2 work hours,
  inside the estimate below; Friday 18:00 does not move.**
- **Chief 18ae6310 (seven points, read on an earlier draft):**
  - The allowlist is now written as what passes, with "everything else is dropped"; the model and
    tier survive because they travel as `--model`.
  - §2.3 is split into this PR and the later widening (already true from round 2).
  - The metered-key rule is now the product rule (the owner's written approval for that use on that
    machine), with 152316 as Echo's instance. A key-only agent gets
    `no-judge: metered-key-not-approved` in the readback.
  - No v1 branches remain in the build sections (already true from round 2).
  - Order step 1 is stated as a subscription token, never a pay-per-use key.
  - §5 now says what Identity's 3 Dec rulings released and what stays held.
  - The work is re-priced at about 22 hours.

**Fresh review of the post-round text (the Chief's point 5, 3 Dec 12:35 PT).** One independent
reviewer, given no earlier context, read only the changes made after round 6 (07581212c2..8bf7a6a1e1)
against current main. Verdict: one concern, now fixed in v14 (2b8a2966af).
- **FR-1 (design, security):** with the new staged default, the fleet's fold calls would still have
  launched today's way, which loads the home's settings, hooks and `apiKeyHelper`. Fixed: the
  locked-down launch applies to all three fold calls whatever the switch says; the switch picks only
  the login.
- **FR-2 (precision):** decision 4, 4a and the plain version now say the resolver's launch branch is
  not shipped when isolation can't be proven, rather than "switched off".
- **FR-3 (precision):** each fold call is marked with its kind (audit, probe, grade), so the readback
  counts grading apart from probe generation.
- **FR-4 (precision):** three line references corrected.
- **FR-5 (precision):** the spec now notes that the key-health listener drops the call context.

Everything else it checked was confirmed against the code: the dev-agent gate, the dev-gated
feature rules, `noteCallOutcome`, the three call sites, `--model` and the oauth-only injection.

**Identity e98ca495 (via the Chief 135ecf77), folded in v15:** yes to the product-rule reading
(152316 is the requirement, never a grant; key-only agents get `no-judge: metered-key-not-approved`)
and to the five AWS and Google names as examples under the allowlist, not the full list. PR B's merge
is released on that point.

**Hours:** about 22 work hours. PR C can open Fri 4 Dec 12:00 PT if a test lane is free by Fri 08:00
PT; otherwise Fri 18:00 PT stands.

## Experience fit

The goal comes from Chief of Staff decision f613b48d and CMT-2088: the server's own calls stop
silently riding an unmanaged login, and the operator hears less, not more.

- **Ordinary case:** on a development agent, FoldAudit picks a pool account with room. If that
  login dies, the pool re-reads and repairs it quietly. A person is told only when repair can't
  finish, when one account keeps failing while the pool reads it as fine, or when no account has
  been usable for a sustained time.
- **Exceptions:**
  - The fleet sees nothing until the readback evidence is in.
  - If the isolation test fails, nothing changes for anyone.
  - PromptGate, the M5 gate behind most of the failures, is **not** fixed by this spec. It waits
    for the widening step, due Wed 9 Dec (CMT-2109). The spec and the plain version both say so.
  - There is no approval or trust surface; the named account is operator-only.
- **Evidence limits:** nothing is measured yet. Success will show as pool-sourced, model-answered
  FoldAudit counts per site on the readback page.

## Proportion

This is a Tier 2 change: security-sensitive, touching credentials and the launch environment. Three
PRs; the spec is about 700 lines. Six rounds were used against a cap of six. ⚠ That is long for one
spec. The cause was real: each round's code-grounded reviewers found genuine wrong claims about the
code, not wording.

## Left behind

These were accepted at the cap. None is a safety, security or data-loss item: the one security-class
finding in round 6 (a failed isolation test plus an explicit "on") was fixed by not shipping the
launch branch, not accepted.

- **Shared breaker veto:** rate limits on the inherited login still pause FoldAudit. This is
  accepted as fail-closed (the fold aborts, as today), and per-login breaker state goes to the
  widening step (CMT-2109).
- **Attribution of the metered-key rule:** The owner's own words in message 152316 could not be
  retrieved (Studio unreachable). The rule only restricts and Identity's 8990d553 restriction stands
  on its own; the spec says so plainly. The verbatim quote is to be added when the Studio search
  answers. Queue: this spec's PR C description.
- **Graduation boundary (two dev machines, 48 h):** kept as guidance; the arbiter may accept
  equivalent evidence.
- **Test-agent rung before development agents:** PR C's live proof runs on a throwaway agent under
  the existing test-as-self skill. No separate default stage.
- **Retry on a second account within one fold:** left to the widening step, where gating calls
  need it.
- **Related-work search terms (placement, drain, quota reset) and Studio registry diffs:** not
  independently re-checked. Queue: `instar dev:claim-check` again at PR C's start.
- **Precision items** (line-number drift, wording): folded where a single edit fixed them.

## Full findings catalog

The per-round findings and their folds are recorded in the spec's git history, commits 9a468a963b
through f2732fc0cc, each commit message naming the findings it folds. A per-finding table is in
echo's session notes for rounds 1 to 3 (r1/r2/r3 findings files). Rounds 4 to 6 are in the commit
messages.

## Convergence verdict

**Converged at the round cap (round 6), with the round-6 fixes unreviewed.** Every design finding
raised in six rounds was fixed in the spec. None was accepted as a safety or security risk. The left-behind items
above are design judgments with stated fallbacks. The spec has no open questions and the builder
never has to stop and ask. It is ready for the Chief's approval of the text. PR C's build started on the Chief's direction
approval (18ae6310); it opens Fri 4 Dec 12:00 PT if a test lane is free by Fri 08:00, else 18:00 PT.

related-work-review-sha256: 8ec533600c9fd213986c405c52b5f88a64fa888db5e3ae8442af3333a70e49a4

### Build-time measurement (3 Dec 2026, Laptop, claude 2.1.336)

The real-CLI gate ran against the installed binary with a throwaway home per input and a local capture
endpoint standing in for the API. Hooks, `env`, `apiKeyHelper` and an installed, enabled plugin's hook
each fired under today's launch (`--setting-sources user`) and none under the locked-down launch
(`--setting-sources ''` + `disableAllHooks`). The config home's CLAUDE.md canary appeared in the
request body under today's launch and not under the locked-down one (HOME's `.claude/CLAUDE.md` is not
read when `CLAUDE_CONFIG_DIR` is set; the cwd's only with the `project` source), so CLAUDE.md is proven
with a positive control like the others. `LEAKING_HOME_INPUTS` and `UNPROVEN_HOME_INPUTS` are both
empty. The second-pass reviewer (PR C, 3 Dec) raised the gap between the spec's five inputs and the
first gate's three; both missing inputs are now in the gate and proven.

### Approval (3 Dec 2026, 14:16 PT)

The Chief of Staff approved PR C to build (message f172ff73, read at 21c789cbee) with three text corrections that change no design: the two switch states stated once (inherited home removed with the switch on; today's login, still locked down and stripped, with it off), one sentence for a key-only agent with the switch off (sign-in token, never a metered key, with a unit test), and three small consistency fixes (fleet-flip criterion names all three calls; the marker is set at three call sites; 18 frontloaded decisions). PR B is not approved: the Chief's points 4 and 5 go to Identity first.

### Identity rulings folded (3 Dec 2026, 14:18 PT, f72d6f36 via the Chief 16ebda8b)

PR B: one empty child environment with named inputs in both switch states (a positive allowlist; the switch changes login selection only and never restores ambient credentials). The one exemption is the existing, untouched agenticSessionHeadless path through Tue 9 Dec 2026, named in §1B and the decision-points table, out of the new routing, under the written metered-use rule. PR C: an agent holding only a metered key is refused with the switch off too (`metered-key-not-approved`, no child), held by a unit test; no hold from Identity.
