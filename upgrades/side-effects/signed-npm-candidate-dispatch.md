# Side-effects review for exact npm candidate publication

Change class: additive — surface: protected npm candidate dispatch

## Decision points

Protected main dispatch takes one full landed commit. Stable release stays push-only. Hosted signing is existing and its authority is limited to the exact revision. The npm credential is scoped to one dedicated step with a fixed candidate tag. Subsequent checks enforce registry and provenance policy without access to the write credential.

## Over-block

Dispatch refuses branch, source, hold, base-version, signing or provenance ambiguity. An npm write followed by a failed verification can leave an exact candidate version visible. Verify that same registry version and digest before deciding what to do next.

## Under-block

A second publisher outside the managed release line could change a tag between observations. Throughput verifies the stable hold and publisher drain before dispatch, and registry readback compares all noncandidate tags. The candidate remains download-accessible by explicit version. The moving tag does not qualify an install.

## Level-of-abstraction fit

The official release workflow owns publication. The fleet installer retains its own authorization and exact-artifact checks.

## Signal vs authority compliance

Package availability, metadata and HTTP success cannot authorize startup. The attestation and recorded registry bytes establish artifact identity. Host admission independently requires live writer exclusion and a separate successful rehearsal.

## Judgment-point check

The route applies deterministic constraints to a human-approved source. It introduces no delegated publishing judgment.

## Interactions

The stable tier resolver remains unchanged. The stable publish step, version cut and release fragment handling remain reachable on pushes only. Candidate and stable share the existing workflow concurrency group.

## External surfaces

Manual workflow trigger with a full source SHA, one named npm dist-tag and exact prerelease version. Normal releases still use the standard version flow and latest.

## Multi-machine posture

Stable updater discovery resolves latest and numeric-only exact and alignment APIs reject the candidate version. Publishing cannot start Studio or Wren. The exact artifact, digest, and verification are routed to the machine owners through their existing release controls.

## Rollback cost

npm versions are immutable. Disable dispatch or keep the hold while examining evidence if a release check fails. Check registry state before any retry. Remove the route through the ordinary reviewed workflow process if its authorization changes.

## Second-pass review

Identity concurred on runtime and test tree 21fbbe6d61727dde0c2bc8346d68cb4aab312ff7. Nine offline candidate tests passed. A live workflow and registry readback remain required for first use.

**Reviewer:** Identity and Security Levels

Independent second pass cf2e7761 concurred on PR head `b798e0fd499d4760f4d4d2627ed9bf3e3459ecf4` against main `ad8b9814ea3433ecfc1a567710d5374b5d46e156`. It explicitly covered the protected publish workflow, candidate release helper, candidate release test and stable parity test. The reviewer rechecked source and hold enforcement, candidate-only publishing, provenance verification and stable publish parity. The M5 run passed on the reviewed head. The evidence commit requires its own verifier record.
