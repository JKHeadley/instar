# Routine daily checks use a model only when a relationship review is due

## What Changed

The overdue check updates one notice and closes it when clear. The health report sends the server summary only to the configured destination. The relationship check starts a review only for a significant contact overdue for attention.

## What to Tell Your User

Routine daily checks use a model only when a relationship review is due. On a quiet day the three checks can finish without starting a conversation. An overdue item that you finished disappears from the local list even without Telegram.

## Summary of New Capabilities

The daily checks run as scripts and can clear an overdue reminder when nothing remains overdue.

## Evidence

Four cases cover the daily checks, including what happens when no relationship review is due. The cases cover quiet days, the report destination, the overdue notice and the review threshold. After installation, check the three scheduled runs over a day.
