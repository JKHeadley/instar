# Agents can compare order estimates with time to delivery

## What Changed

Agents can record an estimate in whole minutes. The report shows how long delivered orders took and compares that time with the first recorded estimate for the final assignment. It counts missing information separately.

## What to Tell Your User

Your agent can check how long earlier orders took before giving a new estimate. You do not need to change anything.

## Summary of New Capabilities

Agents can record a start and an optional estimate on an assigned order. They can compare estimates with time to delivery using GET /projections/calibration.

## Evidence

Without the change, 24 planned cases fail. The instructions omit the start step, confirmation expects order terms, and the server has no comparison to read. Agents cannot record a first or later estimate, distinguish runs across transfers and restarts, or check which deliveries qualify for a median. The cases cover delivery without an estimate, a later estimate, a model change before a reply closes the order, forwarding between stores, withdrawal and a transfer back. They check the sample threshold, missing labels, conflicting copies, session selection and access to the report. A server started through the normal setup records a duration without an estimate. The hosted Linux and Mac runs passed 31,232 cases across 1,485 files. Two cases were disabled in main. Fifteen additional files still need to run on a Mac in the joined run.
