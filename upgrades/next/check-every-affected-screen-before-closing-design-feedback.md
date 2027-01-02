# Check every listed platform before closing a design complaint

## What Changed

When an agent tries to finish a linked design complaint, the Work Board checks every linked feedback entry at one revision of main. It looks for the matching card and source, a diagnosis, the design rules learned from it, evidence of a regression check and a passing comparison for each listed platform. The version seen must include the fix. A missing comparison keeps the card open. The response names the first incomplete entry and tells the agent what to supply. Valid progress stays saved. A review alone is sufficient only when every rule the entry added or sharpened calls for visual review. The platform comparisons still apply.

## What to Tell Your User

If a problem affects both the website and the app, fixing the website alone used to be enough for an agent to mark the work complete. On linked design complaints, the agent now has to record what it checked on both. You do not need to confirm each fix.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The three-platform test checks that a complete first entry cannot hide a missing Mac comparison in the second entry, even if a working copy contains it. The same test checks that an eligible card can close after the comparison reaches main. On January 1, none of the 16 existing feedback entries on the release base or the checked main revision had the required comparison table. Each linked entry needs actual results before an agent can close its card. Tests also cover visual rules with a missing comparison and a mixed entry with a machine rule.
