# Upgrade Guide — vNEXT

<!-- bump: patch -->

## What Changed

The Codex delivery observer now reads transcripts written by Codex CLI 0.172.0. That version writes a per-turn `token_usage_record` line and a once-per-session `additional_tools` item, and the observer stopped at the first of them, so every message to a Codex session waited out its 15-minute confirmation deadline and was marked unknown, while each sweep still reported success. Both are now skipped (neither carries message text). When a transcript grows but cannot be read past its cursor, the observer now names the reason, counts it in its status, and reports it once per reason to the degradation feed.

## What to Tell Your User

Messages to Codex sessions are confirmed promptly again. If a future Codex update changes its transcript format in a way the agent cannot read, the agent now reports it instead of staying quiet.

## Summary of New Capabilities

The Codex delivery observer reports a stalled transcript, with the record type that stopped it, as a degradation.

## Evidence

On the Studio, the 40 newest Codex transcripts (all CLI 0.172.0) contained 8,135 `token_usage_record` lines and 40 `additional_tools` items, the only record types the observer rejected. The one cursor still advancing on 4 Dec stopped right before a `token_usage_record` stamped 17:29:57 PT. The new unit test replays a real 0.172.0 turn (text removed) to a confirmed reply.
