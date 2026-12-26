# A sign-in repair that stops writes down why it stopped

## What Changed

The record of a sign-in repair now names the kind of stop, for example captcha or phone-confirmation, also after the account was signed in another way. Refusals and retries name theirs too.

## What to Tell Your User

If a sign-in repair stops, your agent can later tell you what was in the way.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In the tests a stop at a human check, a refusal for a wrong account and a retry each write their own kind into the event; without the repair the first two write nothing and the third writes unclassified. With invented accounts and the real store in a temporary folder: a stop without a reason gets its kind; after the account is signed in elsewhere and the store is opened again, the first event still says captcha while the repair itself says resolved-elsewhere. A refusal and a retry name their kind. The refusal to use a backup code keeps its own name. Free text that begins with a known kind still becomes unclassified.
