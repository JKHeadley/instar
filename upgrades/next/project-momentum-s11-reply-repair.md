# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

A Telegram reply no longer returns HTTP 500 after a successful send when the optional topic-to-session lookup is unavailable. The daily Project Momentum purpose review also has an owner-facing document and a documented wait pipeline, satisfying the local documentation coverage floor for its added components.

## What to Tell Your User

Replies can be delivered even if a newer message has arrived in the same topic or the session lookup is unavailable. Project Momentum's daily purpose review remains subject to its existing rollout controls.

## Summary of New Capabilities

The purpose review's owner-facing documentation and wait-pipeline reference are available in the architecture docs. The Telegram reply route treats the optional session lookup as optional after successful delivery.

## Evidence

The Mini reproduced both HTTP 500 failures twice, then passed the focused Telegram recovery tests three times after the fix. The earlier nine-file repair passed its focused tests and the M5 slot precheck; this release fragment was added afterward.
