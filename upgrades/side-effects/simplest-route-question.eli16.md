# The reviews now ask whether each check is worth having: Plain-English Overview

**Change class:** no-behaviour-change — wording of two internal review forms and one reviewer prompt

> The one-line version: when we add a safety check, the review must now say what real harm it prevents and what ordinary work it could stop, and where a separate reviewer is required, that reviewer decides whether it stays.

## The problem

On 21 December 2026 the owner had to ask whether a set of safety checks had become over-built. They had. About 1,800 added source lines became about 1,050, and some of what was cut would have stopped ordinary work.

Our constitution already has a rule against this. The design review already asked one reviewer to list every restriction and its cost. In that change the list was never written, and nobody noticed. The final review did ask what ordinary work would be blocked. The author wrote the answer down and went ahead.

## What changes

- **The final review form** gets a short section: the simplest route, and one line for each extra check with its harm, its cost, and what happens without it.
- **The design review report** gets the same section, so a missing answer can be seen.
- **The reviewer decides, not the author,** in every design review and wherever the final review needs a second reader. Each line ends in keep or cut. Protection of security, data, the owner's machine and the owner's messages is not cut this way.
- **Flags from the constitution check** need a change or a stated reason. They cannot be filed as leftovers.

## What it does not do

It adds no new tool, gate or review round. It still depends on the reviewer's judgment, so it makes over-building rarer, not impossible.
