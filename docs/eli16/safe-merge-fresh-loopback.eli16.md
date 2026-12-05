# Safe Merge reads verification on a fresh connection

## The problem in one breath

A change could pass verification and still wait to merge because the merge command reused a connection that the local server had already closed.

## What already exists

The protected merge command reads the verification record and checks GitHub before it merges.

## What this adds

Each local read opens a fresh connection. A known connection failure gets a short diagnostic.

## The new pieces

The transport helper requests a fresh socket and the regression checks that separate reads use separate sockets.

## The safeguards

The usual verification requirements and refusal behavior still apply. A failed read still blocks the merge.

## What ships when

The repair needs a full verification run and the signed activation path. The focused run has passed.

## What you actually need to decide

No new operator choice is needed for ordinary merges after the repair goes live.
