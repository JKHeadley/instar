# checked.sh: shell checks whose failure stops the script (plain-English overview)

**Change class:** capability — ladder: not applicable: a new shell helper file and its tests, which nothing in the product calls, so there is no switch to stage, and agent scripts adopt it by choice

Scripts often ask "is this file there?" before doing something. The usual shell test gives the same answer, "no", when the file is missing and when the script simply could not look (no permission, a broken link, a disk error). On 14 Dec that mix-up let seven reviewed scripts carry on as if nothing were there, and several install steps had to be done by hand.

This adds one small helper that scripts can use instead. It answers "there" or "definitely not there", and for anything else it stops the script with a clear STOP message. It also checks file fingerprints so that two failed reads can never look like a match. Nothing uses it yet; scripts adopt it when they are next written or changed.

## Seen before

- **Searched:** the repo's script helpers and the agent's install kits for the same checks.
- **Found:** 2026-12-14, the install kit's own helper, which told the cases apart but could not stop the script from where its callers ran it.
- **Differs:** this one stops the script when it is called directly, and is tested the way scripts actually call it. Called inside $(...), only that inner part stops.
