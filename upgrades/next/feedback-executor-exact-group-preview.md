<!-- bump: patch -->

## What Changed

The feedback fixer can preview one Initiative's current position among eligible groups while live starts are capped at zero. The preview uses the current owner and returns an unavailable state when it cannot read that owner.

## What to Tell Your User

You can ask the agent whether one feedback group qualifies and where it sits in the current queue. The lookup creates no fix attempt.

## Summary of New Capabilities

Read the eligible position of an exact Initiative through the feedback execute preview endpoint.

## Evidence

The change includes candidate-order tests, authenticated route checks and a production lifecycle check with the live cap at zero.
