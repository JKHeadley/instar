# Side-Effects Review — Exact Feedback Group Preview

Date: 2026-12-02. The preview adds one authenticated read to the existing feedback executor. It runs the existing candidate ordering on the canonical owner and returns a specific Initiative's eligible position. It cannot run the executor or spend a start. This is the read-only stage authorized independently of the full live selector.

## Decision-point inventory

The route validates the exact ID and trusted credential, checks the existing owner and lease epoch, and projects only defined status fields. Candidate eligibility and live authority use the existing executor decisions. No start authority or automatic action is introduced.

## Over-block and under-block

A scoped credential, stale owner, bad peer response, missing source checkout, disabled executor, or failed ranking produces explicit refusal or unavailability. An authorized caller can retry against the current owner. The read never infers execution readiness from rank. The result is point-in-time and cannot guarantee a later place in the queue.

## Layer and interactions

Candidate membership remains in the executor service. The read uses existing owner transport and no per-target cache, with the same canonical shape on direct or delegated requests. The owner validates the bound lease and the origin rechecks it before presenting the result. Ordinary status and work selection use their existing paths.

The route uses a deterministic API and lease boundary under Signal vs Authority. Deterministic validation does not interpret user intent or authorize a launch. No scheduler, approval or verification path is altered.

## External and multi-machine surfaces

The new capability exposes only the requested Initiative ID, eligible position and bounded operational observations. A standby forwards one read to the current owner in the existing authenticated agent mesh. It cannot cache or replay a stale result, and no data migration or persistent preview state is needed.

## Rollback and evidence

Remove the preview read and its awareness/capability entries. No data needs repair. Verify the exact service candidate ordering, the mounted integration route with scoped-denial and canonical peer checks, and the production executor lifecycle at a zero start cap. Independent design rounds agreed on the bounded owner hop and fixed output shape. Two independent implementation reviewers concurred on staged source tree `40d3ca72`. On the M5, TypeScript passed and all 147 focused tests passed across unit (134), integration (11) and lifecycle (2). Full shared verification remains the merge evidence.

## Class-Closure Declaration

- defectClass: `unbounded-self-action`; closure: n/a. The preview returns an observation and creates no attempt, publication, worker or new action authority.
