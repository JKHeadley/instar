# Older corrections show after a good retry

## What Changed

If "Show older corrections" fails and you press it again, the corrections now appear as soon as the server answers, and the note about the failure goes.

## What to Tell Your User

Older corrections appear after a retry that works.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chrome on 25 December 2026, on the shipped page with made-up corrections, a failure followed by a good retry showed none of the loaded corrections in all three tried orders: before the last page, before a page with another behind it, and after two failures. With the change they appear in all three, and the failure goes. Five cases in a new file run the shipped page with its own button: a failure and a good retry on the last page; the same with another page behind it; three failures, which ask for the same page until it works; a later page that fails while the earlier ones stay; and paging without a failure. Four are planned to fail without the change; one is a control.
