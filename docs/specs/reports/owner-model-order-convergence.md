# Review of Direct Owner Model Orders

## ELI10 Overview

The owner can ask once to change the model in matching conversations. The server checks who asked, saves only that choice and keeps the conversations open.

## Original vs Converged

The original command matched only a whole message. The actual instruction followed two related requests. The revised grammar recognizes those requests, then sends them to the agent separately. The reply distinguishes pre-existing pins from newly saved changes.

## Iteration Summary

1. Operations and One Decision Card reviewed source 538dcecd. They raised the already-set model, the restart worker and the receipt location. The revision reports an earlier scheduled switch separately, preserves explicit switch and breaker actions and stores receipts in protected local state.
2. Operations reproduced redelivery of a consumed command after a failed acknowledgement in 1a5db704. One Decision Card checked compound grammar, local storage and switch handling. The reply helper now extracts remaining instructions before contacting the messaging service.
3. Both reviewers concurred on c196364e. Operations exercised successful delivery, rejection and synchronous throws for both message shapes. One Decision Card verified the caller and the independent routing of earlier instructions.

## Scope of review

These were independent source and behavior reviews. No conclusion about the reviewers' model families or live deployment follows from them. Integration and lifecycle verification run separately.
