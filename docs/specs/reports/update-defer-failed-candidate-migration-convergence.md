# Convergence report for deferring failed update migrations

related-work-review-sha256: f152041a318eb3783ae13284ecbafa108ceef474b776486d9066b2c8282cbc72

| Review | Outcome |
| --- | --- |
| Integration and lessons review | The original removal still allowed retries through a PATH-selected executable or without a directory. Restrict migration to the promoted CLI with an explicit target. Distinguish promotion from a successful startup migration. |
| Identity source review | The initial explicit-directory change could still omit a blank target. Reject blank targets before spawning. Identity concurred on source tree 926b797b, including the blank-directory regression. |
| Independent model review | The first pass timed out. Subsequent GPT-6.2 Astra passes raised gaps about marker ownership, interrupted replay, warning completion and measurable managed-script outcomes. The updated scope gives no startup readiness guarantee, documents existing marker behavior, and defines route-specific preservation and managed-script comparisons as an activation condition. Whole migration replay idempotence remains unverified. |

The source review covers the exact candidate invocation and removal of legacy execution from future updaters. The rollout of already-installed legacy versions requires independent containment.
