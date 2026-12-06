# Merged worktree release review disposition

Seven review rounds examined the original combined report and deletion proposal. Independent Codex review used gpt-6.2-astra. Findings included legacy custody bypass, hidden edits, activity recording failure, startup and downgrade races, and generated files edited in place. The standards check also identified availability and rollout concerns.

Chief narrowed the scope on 2026-11-24. This approval covers only an offline advisory report with no mutation or runtime integration. The remaining deletion, archive, scheduler and custody findings are recorded in the separate removal follow-up and are unresolved for that future scope. The report's acceptance checks cover missing and contradictory evidence and confirm the command has no mutation path. No reviewer verdict on deletion is claimed.

## Round 8 (2026-12-06): related work and replay time

Machine Stewardship requested this round (follow-up 3e137486) before the pull request is taken in. It adds the spec's related-work section, which the commit gate now requires, and states the replay time format. One independent reviewer (Claude, fresh context, read-only) challenged the related-work decisions for missed overlap and reviewed the time check and the fixture tests. It found an open pull request (#3493) and a merged one (#4075) missing, and found #3452 set aside too lightly. Both were added, the search was widened to reaper and reclaim, the merged-PR source is marked partial, and the removal follow-up now requires reconciling #3452 and #3493 with this report before any removal. It also asked for exactly three millisecond digits in the replay time; done. The pre-push hook then refused the branch because the ladder line named no registered entry; it now says not applicable, with the reason that the report has no feature switch, which the reviewer confirmed against src/ and the ladder registry. The reviewer re-read the final text and concurred, apart from approval wording, which was corrected. No external (cross-model) reviewer ran in this round: the front matter's cross-model-review value records the earlier Codex review of rounds 1 to 7, and whether a fresh cross-model review is needed is left to the Chief of Staff. Machine Stewardship (618d18f7) corrected one related-work reason: disk custody sits with Disk Steward, not Machine Stewardship. The design and the report-only scope are unchanged, so the earlier approval no longer covers the new body and a fresh approval is needed.

Round 8 related-work digest: 3b7083d0d294bcf36e6911683cad1fd67294bd6de100b813a0454d7b487239a7


## Round 9 (2026-12-06): removal design references

The first tracked-marker draft was refused by the carrier lint because the Stewardship topic has no CMT-shaped frozen carrier excerpt. The revised wording preserves the removal prerequisite as an explicit rule and points to the exact separate design by Git blob. Machine Stewardship must reconcile #3452 and #3493 before removal, and archive creation, removal and legacy custody changes require separate convergence and opt-in.

An independent Codex delta reviewer read the exact blob, validated YAML, embedded JSON and the body digest, and concurred that the report remains manual and read-only. The exact draft passed the orphan-deferral predicate, the carrier lint and the related-work preflight before approval.

Standards-Conformance Gate unavailable for the isolated draft. The installed endpoint returned HTTP 400 because the draft was outside its canonical spec directory.

Chief of Staff approval abb9ceac-3875-43fd-a522-67c5c003994b covers the exact digest below. The earlier design cross-model review disposition carries forward for this metadata delta.

related-work-review-sha256: 5a572808002ece0329d179c1555015fc40134b3659033600f39223ba07fe87cb
