# The health report recognizes send-only Telegram startup

## What Changed

When a separate process receives Telegram updates, the server starts an adapter for sending messages. Boot status now records that step.

## What to Tell Your User

The health page can now show that messaging started when a separate process handles incoming Telegram messages.

## Summary of New Capabilities

This corrects the existing status report.

## Evidence

On December 24 a server that had been ready for 46 minutes still reported messaging as not started. The regression checks the startup code for this arrangement. The running server needs a new boot after the update to show the corrected status.
