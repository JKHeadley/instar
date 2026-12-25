# A second invite pasted during a check is no longer thrown away

## What Changed

If you paste a second invite while the first is still being checked, the second one now stays in the form.

## What to Tell Your User

If the form says that this invite is not checked yet, tap "Check it" again. The first invite shows at the top of the page after the next good check or a reload.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The shipped page of both versions in Chrome on 25 December 2026, made-up text, every request answered by a stand-in. A second invite pasted during the check, pasted in the 0.9 seconds after it, or typed into a form opened meanwhile: lost in all three cases before, kept in all three after. The normal check closes the form in both versions. The request and its body are the same in both versions. Six cases on the shipped page. Three fail without the change: a second invite pasted during the check, one pasted just before the form would close, and another form opened meanwhile. Three pass before and after: the normal check, the form closed by hand, and an invite that is refused.
