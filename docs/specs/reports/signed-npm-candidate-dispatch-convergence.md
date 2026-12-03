# Convergence report for exact npm candidate publication

related-work-review-sha256: 58b36722dd01ee4681f7e6f330dcadbb99ae461d8db63e93415cb8cfaf440d9a

| Review | Outcome |
| --- | --- |
| Candidate route and updater containment | Reuse the existing release job, keep stable writes push-only, constrain the candidate to the protected dispatch SHA and prerelease, check stable hold and tag readback. |
| Identity early review | Required a reviewed hosted signing scope and cryptographic provenance rather than a registry URL. |
| Incident custody and exact source review | Identity cleared the isolated unchanged hosted signer for one reviewed SHA and concurred on source and test tree 21fbbe6d. Signed source, invocation, workflow certificate, transparency and digest checks now precede smoke. |
| Independent model review | Codex GPT-6.2 Astra timed out. No model verdict was available. |

The offline route and provenance-policy tests pass. Authorization of the exact first run remains conditional on effective stable hold and drain, eligible landed source, and the live evidence determining whether the published candidate can be admitted.
