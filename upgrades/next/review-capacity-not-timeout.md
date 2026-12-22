<!-- bump: patch -->

## What Changed

A cross-model spec review on a busy machine now waits for a free model slot as long as the review itself may take, and when no slot frees up it says so instead of reporting a timeout.

## What to Tell Your User

Spec reviews by an outside model sometimes failed after a few seconds with "timeout", even when a long time limit was set. The reviewer had not run at all: the machine's shared model slots were busy and the review gave up waiting after 5 seconds. It now waits up to its own time limit, and a review that still finds no slot is reported as "capacity-unavailable".

## Summary of New Capabilities

A cross-model review waits for a model slot up to its review time limit, unless the operator set the slot wait, and the failure class names a full slot cap separately from a reviewer timeout.
