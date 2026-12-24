# A date or a phone number no longer holds a message back

## What Changed

The check for internal code names in outgoing messages took plain dates such as 2026-12-31 and phone numbers such as 415-555-0132 for code names. When no reviewing model could be reached, such a message was held back. A hit must now contain a letter as well as a digit. Real code names are still found.

## What to Tell Your User

A message from me that contains a date or a phone number is no longer held back just because my reviewing model cannot be reached.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The old and the new check were run on the same sentences on 2026-12-24. The old one reported 2026-12-31, 24-12-2026 and 415-555-0132 as code names, the new one does not. Both report a work item number, an internal name, a code name next to a date, and the time pattern of a scheduled job. New unit cases cover the dates, the phone number, and a code name next to a date. On the old code exactly the two cases for the dates and the phone number fail, and the other 21 of the file pass. With the change all 123 cases of six test files pass, none skipped, and all 58 lint steps pass, types included. How often a real message was held back for this reason is not known.
