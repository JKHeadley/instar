---
title: Approvals in the Paired Instar App
---

Once the owner has turned approvals on in a paired Instar app, approval requests go there, and they confirm the exact change with Face ID or Touch ID. Until then an owner with Telegram gets a card with Approve and Not now there, and an owner without it finds the request in the app, which asks them to turn approvals on first. Telegram is never a prerequisite for the app.

Use POST /trust/requests with the exact change. A response with via device and sent means the request is durably listed for an accepted device; awaiting-acceptance means the request is listed but app approval setup is still needed. Never treat either as approval. GET /trust/requests includes current approvalDelivery state and the request list, and open requests appear in Needs-you. An unknown device read or unconfirmed chat delivery is not an empty request list.

When the request is in the app, ask the owner to review it under “Approvals” (called “Changes to approve” in older versions). Never approve on their behalf.

When the GitHub connector opens a pull request, use the Codex Apps write setting in a trust grant request. The approval gate validates the target repository and requires owner proof for a standing grant even when the displayed level is already Log. GitHub pull request edits use the modify setting. A merge requires exact approval for that action.

Standing GitHub pull request permission is limited to the JKHeadley/instar repository. Other repositories still require approval for each pull request action.
