# Verification group following #4312

The six-member composition on protected main e2c90e49 has tree 136640dd8c282fb1e1a7b070a48c4d1e2e763024. It combines #4302, #4048, #3909, #3905, #2841 and #2863. The four release-fragment preflight files in src/localVerify are byte-identical to main. #3893 and its stale-head queue removal are outside this composition.

The audit workflow reads the cadence register and maintains its marked issue. A malformed register leaves the issue untouched. The lint chain in package.json runs the register check. A lapsed audit is reported for its owner. The merge runner classifies refusal reasons into bounded codes. The auto-merger records those reasons and clears a gave-up episode after confirming closure and rechecking lease and episode identity. These operations affect issue state, logs and saved merge episodes. The overlap advisory and documentation changes are also included. Reverting code cannot retract an issue update or recreate an already cleared episode.

Five paths from the earlier nine remain changed: .github/workflows/required-audits-cadence.yml, docs/audits/required-audits.json, package.json, src/monitoring/GreenPrAutoMerger.ts and src/monitoring/MergeRunner.ts. A new exact full run must cover this composition and its review evidence.

## Second-pass review

**Reviewer:** independent_4312

Concur on source tree 136640dd8c282fb1e1a7b070a48c4d1e2e763024 and the group artifact. The four local-verifier files match the base. The five remaining paths preserve the workflow’s marker-owned issue, keep lapsed age advisory, bound refusal diagnostics to five classified codes, and restrict cleanup to directly confirmed terminal PRs after checking the lease and episode identity. The source and artifact review found no blocking interaction. Fresh verification remains due on the evidence-bearing tree.
