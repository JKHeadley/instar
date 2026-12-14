<!-- bump: patch -->

## What Changed

A successful check of an older commit can finish after a later change has already earned credit for matching a tested tree. The verifier now keeps that credit unless it can prove that the completed check covers a later commit.

## What to Tell Your User

An older test finishing late could cause the next change to repeat a full check. The verifier now keeps the newer result in place. No setting needs to change.

## Summary of New Capabilities

The verifier records why it retained a credited commit when it could not establish the order of two results.

## Evidence

The regression cases exercise the recorded pass and the saved main status after an older result, a newer result, divergent history, missing history, direct parent evidence and a concurrent change.
