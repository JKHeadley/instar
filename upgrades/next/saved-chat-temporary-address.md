# Retry a saved web chat message when the agent address briefly disappears

## What Changed

Use the existing retry schedule for a final message send when the agent has not confirmed that the conversation is missing.

## What to Tell Your User

If the agent address briefly goes offline, your browser can retry the saved message. When the agent confirms the conversation is gone, your text stays available for review.

## Summary of New Capabilities

None. This is a correction.

## Evidence

A generic missing-address reply leaves the send eligible for a retry. An explicit missing conversation stops automatic attempts. The tests distinguish a generic missing address from an unknown conversation and compare the destination, request identifier and bytes after the saved message is reopened.
