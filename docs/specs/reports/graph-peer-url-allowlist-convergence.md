# Convergence Report — Conversations graph reaches peers over the allowed tailnet route, and a route it refuses itself counts as unavailable

## Cross-model review: codex-cli:gpt-6.2-astra

A real GPT-tier external pass ran through the agent's own codex CLI (`gpt-6.2-astra`, `status:ok`) in every round (1–6). Gemini is not installed on this machine (`gemini-not-installed`). The internal Claude reviewers ran as two combined subagents each round: security + adversarial + scalability, and integration + decision-completeness + lessons-aware (including experience fit). The Standards-Conformance Gate ran on the Studio by markdown, twice per round where the Studio was reachable. It degraded locally on the M5 (`degradeReason: error`), and the Studio was unreachable during round 2's first attempt (it restarted for the 1.3.2147 update, 07:09–07:10 PT).

## ELI10 Overview

The machines keep a shared conversation list in sync. The Studio could not reach the MacBook, because the sync refused the one secure route between them: an encrypted address on our private Tailscale network. The operator already has a setting for extra trusted secure addresses, and most machine-to-machine features read it. The sync did not, either when reading signed records or when sending updates. This spec makes the sync read that setting, and the setting gets only our own tailnet, only on the Studio.

The second fix is about honesty. When the sync refused its own route, it sent nothing, yet it wrote down that the other machine had answered in a way it could not check. That note never clears for a machine you cannot reach, so the sync stayed stuck. Now a route the machine refuses itself counts as "can't reach right now", like a machine that is switched off. The step that declares a machine lost still refuses while our own setting is what hides a machine, so a live machine is not written off by mistake.

The review also found that fixing the route does not, on its own, restart sync across all the machines. The MacBook's sync group has only two members, the MacBook and the retired old Studio. The old Studio was retired by hand, which the recovery flow refuses on purpose. So restoring the group is a separate choice, recover it or start fresh, and that comparison goes to the Chief of Staff at 13:00 today.

## Original vs Converged

- **Originally** the spec changed one call (the signed-record reads) and claimed every other peer call already read the setting. **Review showed** the update-sending call, which carries the sync's access token, also ignored it, and six unrelated features do too. The converged spec covers both sync calls and names the six as follow-ups.
- **Originally** the setting was "read on every call" and undoing it was "immediate". **Review showed** that setting cannot be changed through the API and is read once at start-up, so it is a file edit plus a restart. The converged spec says so, and I do it through the Studio's Stewardship turn.
- **Originally** the setting went on every machine. **Review showed** the setting is shared by every feature on a machine, so it would widen where unrelated features send credentials. Converged: the Studio only, with its old value recorded for rollback.
- **Originally** the spec stated that a token can only reach our own machines. **Review showed** nothing ties a machine to the address it advertises. Converged: it states plainly that every device on our tailnet is trusted with the sync token, the same trust our tunnel domain already has.
- **Originally** the second fix just stopped writing the note. **Review showed** that would quietly let the recovery flow declare a live, blocked machine lost. Over three rounds, that became a check the recovery flow runs on its own fresh probe. It refuses when any machine had a route refused by our setting and nothing answered, including the mixed case of one refused route and one timeout.
- **A third part was added and then removed.** The review found a permanent note on the MacBook for the retired old Studio. A rule to retire it grew into a question about recovering the whole group, and it moved out to the Chief of Staff's decision (section 4).

## Iteration Summary

| Iteration | Reviewers who flagged | Design findings | Left behind | Spec changes |
|---|---|---|---|---|
| 1 | GPT (1), security (2), integration (4), Gate | 7 | 9 | Replication call added; edit-plus-restart; tests through real calls; posture markers; part three (refusal retirement) drafted |
| 2 | GPT (3), security (4), integration (3), Gate | 10 | 8 | Part three split into recovery-only and after-loss steps, then found unworkable (revocation by hand, two-member graph, lease holder) |
| 3 | GPT (2), Gate | 2 | 4 | Part three removed and the recovery decision moved to the Chief of Staff; list on the Studio only; planning check added |
| 4 | GPT (2), security (1, same as GPT) | 2 | 1 | Planning uses its own probe; mixed refused-plus-timeout counts as blocked |
| 5 | GPT (2) | 2 | 2 | Check covers any probed machine; unprobed-target backstop; boot-503 rule stated |
| 6 | GPT (2, folded at the cap), security (0) | 2 | 3 | Empty-resolver counts as unprobed; pre-existing lists recorded before merge, code revert named as their rollback; distinct policy-blocked error; signature change named |

Standards-Conformance Gate: round 1 ran on the Studio (4 and 4 flags; locally degraded: error); round 2 ran (6 and 5 flags, after the Studio came back); round 3 ran (4 and 4 flags); rounds 4–6 not re-run (the planning-check text changed, the flagged standards did not: the same left-behind items recurred each round).

Internal reviewer model: the authoring session's model, Opus 5.5, all rounds (no tier escalation).

## Proportion

Tier 2 (security-sensitive: credential egress and custody planning). The spec is about 170 lines; the change is two option wirings, one outcome-classification change in `peerRaw` and one planning check. Six rounds used of a six-round cap. ⚠ That is a lot of review for a small code change. Most rounds were spent on part three and the planning check, which is where the real risk sat.

## Left behind

- The source-session status poll's existing give-up limit (Gate, rounds 2–3): unchanged by this spec; the poll now uses it for one more case. Not reopened here.
- Whether a boot-marked 503 should count as unavailable (Gate, rounds 2–3): the existing BootReadiness rule; stated in item 7 and not reopened.
- Refusal rows stay per-machine signed state (Gate, round 3): an existing surface; this spec only stops writing one class of them.
- Bearer sent before identity is verified (Gate, round 3, Know Your Principal): accepted and stated in section 2, inside the Chief of Staff's tailnet boundary. Binding each machine to one exact hostname needs its own spec (section 5).
- `multiMachine.peerUrlAllowlist` is a per-machine key (Gate, all rounds): existing key; making it shared would change every caller at once. Recorded under the multi-machine posture.
- The six non-graph callers that omit the list: follow-up handoff to the owning projects (section 10).
- The replication runtime treats a bad answer differently from `peerRaw` (security, round 3): stated in section 3.
- Experience fit: parts one and two are needed for both recovery options and enough for neither (integration, round 3): stated in section 4; facts handed to the 13:00 comparison (lease holder, M5 publication at discovery).

## Full Findings Catalog

Round 1
- GPT, design: part-two tests stubbed the call containing the defect → tests go through the real `peerRaw` with fetch and the resolver stubbed.
- Security, design: "unavailable is non-blocking" overstated, since positive custody needs a fresh baseline → section 3 names the cold-unverified gate.
- Security, design: a refusal row for a revoked member never clears → became cause 3, then section 4.
- Integration, design: the replication runtime ignores the list → part one covers it.
- Integration, design: the M5's row for the old Studio blocks recovery → section 4.
- Integration, design: rollback is not immediate → edit plus restart.
- Integration, design: the part-two test bypassed `peerRaw`, and the wiring test was source text → behavioural tests.
- Precision items (no bearer on custody calls, config reload, mixed-case wording, marker format, which machines, peer-behind, log once per reason, poll side effect, persistence difference): fixed in passing.

Round 2
- GPT, design: retirement unblocked signing before recovery settled → recovery-only step; later removed.
- GPT, design: the registry does not bind identity to hostname → trust stated in section 2.
- GPT, design: no multi-key negative test → moot after part three was removed.
- Security, design: the safety mechanism was misnamed; the premise was abandoned, not voided; a machine revoked outside the flow is refused; a stale loss could retire a later row → part three removed.
- Integration, design: installed-roster check, lease holder, two-member graph → section 4 and the 13:00 comparison.
- Gate: boot-503, re-pair binding, poll limit, redundant predicate, per-machine key, maturation → left behind or moot.

Round 3
- GPT, design: setting the list everywhere widens non-graph egress → Studio only, value recorded.
- GPT, design: planning loses its block without the row → planning check (items 5–6).
- Gate: poll limit, boot-503, refusal locality, pre-ship route proof, principal → left behind; a pre-merge health request from the Studio was added to section 8.
- Internal reviewers: design 0.

Round 4
- GPT and security, design: mixed refused-plus-timeout escaped the check, and a stored set had two meanings → planning uses its own probe, with "any refused and none answered".

Round 6
- GPT, design: a resolver returning zero candidates passed the check → counts as unprobed.
- GPT, design: a pre-existing list on any machine takes effect at update → lists recorded before merge; the code revert named as their rollback; wiring test with a pre-existing suffix.
- GPT, precision: the non-blocking statement narrowed; the boot-503 exception named → fixed.
- Security: design 0; implementation notes (signature, distinct error, frontier-page calls) → folded.

Round 5
- GPT, design: the check covered only removal targets, while today any historical member's row blocks → any probed machine.
- GPT, design: no proof that each removal target was probed → `target-unprobed` backstop.
- GPT, precision: 403 origin stated as inference; boot-503 stated as an exception; the overview promise narrowed → fixed.

## Convergence verdict

Converged at the round cap (6, Tier 2). The final round's two design findings were both conservative and small, and were folded in without a seventh round. The empty-resolver case now refuses, and pre-existing lists are recorded before merge with the code revert named as their rollback. Neither opens a new path, and both only add refusals or record-keeping, so I accepted them at the cap rather than escalate. No safety, security or data-loss finding is left open in this spec. The security reviewer's last read was design 0. Graph recovery, where the real remaining risk sits, is out of this spec and goes to the Chief of Staff's decision (section 4). Spec is ready to approve and build.
