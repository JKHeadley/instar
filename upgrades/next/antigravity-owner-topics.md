# Antigravity works in the owner's own Telegram topics

## What Changed

An Antigravity account serves only its owner's own work. On an agent that more than one person can reach, the check for that recognized a single Telegram topic as the owner's, the lifeline. Every other topic set to Antigravity was refused with `antigravity-not-owner-work` and started on another engine. The check now also reads the topic's verified operator, which the server records from each authorized message before the session starts. A topic whose verified operator is the configured owner counts as the owner's.

## What to Tell Your User

If you ask me to use Antigravity in one of your Telegram topics, I now can. Before, I fell back to another engine in every topic but one.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 2026-12-22 an owner asked for Antigravity in an ordinary topic. The topic was set to it, and the server started Claude with the reason `antigravity-not-owner-work`, although the topic's verified operator was the owner. Unit tests cover the owner in an ordinary topic and in the lifeline, and that another person, another platform, a topic without a record, a missing store and an unset owner are still refused. The change has not yet run on a live server.
