# Convergence report — Telegram session access recheck

## Cross-model review: codex-cli:gpt-6.2-astra

The installed Codex CLI gave a separate opinion. The implementation reviewers were also Codex agents. This is independent review without provider diversity. The CLI flagged limitations involving machine takeover, roster consistency, existing bootstrap inputs, and ordering of evidence. The release coordinator resolved the release scope. The exact-tree reviewer independently checked the implemented ordering and transcript handling.

## ELI10 overview

Telegram sessions need to know whether a forum has one human reader or several before granting ordinary access. An expired check and an administrator bot that did not appear in the old count could strand a lone owner with limited access. The change checks again, accounts for confirmed service bots, and sends a startup notice when it limits access.

A broader audience still has reduced access. A group that was marked private can gain another reader. A verified conflict makes the setting ineligible on the machine that recorded it. The remaining cases involving incomplete bot membership information and conflicts that are unavailable after machine takeover are tracked in the December 7 roster review.

## Original vs. converged

Review found that older automatic confirmations could bypass the new reader check, and a queued prompt could skip it after a server restart. The final candidate checks both paths. It also establishes whether a non-owner actually spoke in the exact forum before using their message as reader evidence. Limited sessions use a fresh engine transcript and retain the existing topic bootstrap. The implementation keeps prior proof only to its original expiry when the new result is inconclusive.

## Iteration summary

| Iteration | Review | Findings and disposition |
| --- | --- | --- |
| 1 | Independent implementation review and Standards-Conformance Gate | Legacy automatic confirmation, restart replay, and forum sender identity required changes. The final implementation adds all three checks. The advisory identified timing, continuity and live-user evidence gaps. |
| 2 | Independent exact-tree review and separate Codex CLI read | Verified exact forum ingress, restart binding and staged source. The CLI flagged takeover and changing membership between observations. The release coordinator assigned outage continuity and residual non-admin bots to the roster review. |
| 3 | Security, adversarial, deployment, performance, decision completeness and lessons lenses, CLI and Standards-Conformance Gate | Documented safe rollback, bounded waiting, evidence retention, live verification and preserved bootstrap inputs. The exact-tree reviewer confirmed start-order arbitration between a clean lookup and a later live conflict. No further design changes are required within the approved runtime scope. |

## Proportion

Tier 2. Three review iterations for a privacy-sensitive change to an existing service. The final implementation tree is `c30e44d3ab9563dcb1cd7703116f2c86909a7d22`. The isolated test machine ran nine focused files with 192 tests and zero failures.

## Left behind

- A successor may be unable to recover an earlier local conflict while Telegram is unreachable. The release coordinator cleared the scope and assigned this case to the December 7 roster review. A known non-admin peer or a non-admin serving bot alongside a known administrator bot can still inflate the estimate and is assigned to the same review.
- Equal provider totals do not establish an atomic membership snapshot. Better roster evidence is part of the same review.
- Engine-only continuity and bootstrap inputs without audience binding are part of the December 8 review. Limited sessions retain the existing bootstrap while withholding a stored engine resume ID that carries no audience.

## Full findings catalog

- Security and adversarial review found three live-path issues. The final code refreshes inherited confirmations, binds queued prompt delivery to the saved session and audience, and treats sender identity as forum evidence only when it came from the exact trusted source chat. All were reread on the final implementation tree.
- The CLI asked whether an older clean result can finish after and clear a newer live conflict. Source review confirmed the tracker assigns the order before its provider wait. A verified non-owner conflict advances the conclusive revision before yielding. The older result fails that check before mutating proof or conflict state. No additional interleaving test was run.
- Deployment review found that reverting to older code can ignore a saved conflict. The plan requires stopping affected forum launches, preparing the exact correction for an authorized operator, and checking scope before restoring service.
- The advisory reviewed 106 standards. Timing limits are provisional service defaults. Five minutes is the inherited proof lifetime. A check accepted within one second skips a redundant provider read. Five seconds bounds the immediate provider wait, and three seconds bounds the notice wait. Provider calls can remain in flight under the adapter's existing timeouts and bounded retries. The live test must record rate limits, startup latency and notice receipt ordering.
- Independent review judged withholding an unbound engine resume ID only for limited Telegram sessions the narrowest safe change to the engine. The existing topic bootstrap remains. Its direct-spawn briefs need separate audience binding. The CLI found no observed disclosure in this candidate.
- Related work kept the existing MemoryPrivacy resolver and retirement path. The search included project inventory, design files, open and merged PRs, and the project map. Registry coverage remains partial. A targeted search of the November 3 to December 4 merged window for revocation and failover returned no additional match. Team access propagation remains relevant to the roster review.
- The Standards-Conformance live-proof concern remains open for rollout. The 192 focused tests used fixtures. Shared full verification, installed-agent startup with Telegram disabled, and a live test driven by an authorized user in an isolated Telegram forum are separate checks.

## Convergence verdict

Converged for the approved release scope at round 3. The implementation is ready for the publication gates. The tracked roster and bootstrap limitations, live test, and rollout checks stay on the release record.

related-work-review-sha256: ff8c7c00920d12da4511f9216f057fa4d0fac1038d3d0ab4a6eefaad38ded0bf
