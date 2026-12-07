# Approval Requests Reach The Local Owner

<!-- bump: patch -->

## What Changed

Local external-operation approval refusals now follow a saved request and an actual current-owner approval surface. Requests are saved before cards are sent, Telegram approval messages use the bounded visible owner-decision lane, and failed or uncertain delivery is explained to the asking session. Current accepted-device approval remains available when chat fails. The exact observed GitHub fetch_pr connector tool is classified as a read without widening write or sign-in permission. The installed hook validates actionable approval status and keeps its existing timeout active through response parsing.

## What to Tell Your User

When I ask for approval on this machine, I will tell you where the request is available. If I cannot deliver it or cannot confirm delivery, I will explain that instead of saying I am waiting for your answer. Changes still need your existing permission.

## Summary of New Capabilities

| Capability | How to Use |
|---|---|
| Truthful local approval status | The existing external-operation route and updated hook report a delivered chat request, an accepted-device request, or a plain refusal reason |
| Who raised a request | Each approval request records the session that raised it, as a separate trust record; it is a label only and changes no decision |

## Evidence

Rebuilt on current main on 3 December 2026: GitHub pull-request reads are already classified on the server by main's rules, so that part of the original change was dropped. Focused unit, HTTP and lifecycle runs on the rebuilt branch are listed in the pull request.
