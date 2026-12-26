# A missing record no longer counts as a false claim

## What Changed

When your agent says that something is done and the check finds no matching step, the record says unknown. Before, it said that the claim was contradicted.

## What to Tell Your User

Your agent pushed a change in one turn and mentions it in the next. The check looks only at the second turn. It used to record a false claim; now it records that it does not know.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Of 39 judgeable whole messages sampled across 14 to 26 December 2026 (UTC), 36 flags were wrong, two were minor and one mattered. Coverage was incomplete on 23 to 25 December. Eight planned cases fail without the change and pass with it: no matching step, a step from an earlier turn, a kind of step the check does not know, a different step, two claims of which one has no match, and the two cases that go through the server. A real match still counts as confirmed.
