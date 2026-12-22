# Reading Antigravity's allowance after Google moved the page

**Change class:** correction — corrects: observed: on 2026-12-21 the page the Antigravity quota reader opens showed no usage, because Google split "Models & Usage" into "Models" and "Usage"; the reader would have returned no reading — surface: the reader opens the "Usage" screen and its parser accepts that screen's heading

## What happened

Your agent can show how much of your Antigravity allowance is left. It opens Antigravity's own settings page in a browser, the way you would, and reads the numbers. Google used to show them on a page called "Models & Usage". It has now split that page in two: "Models" for choosing models, and "Usage" for the numbers. The agent was still opening the first one, where there are no numbers any more.

## What changes

The agent opens the "Usage" page. It also recognises the new heading. The word "Usage" appears in the side menu of every settings page, so the agent only accepts it together with the line printed under the real heading. That way it cannot mistake another settings page for the right one.

## How we know it works

Both real pages were read on 21 December and saved as tests, with the account name replaced. The tests check that the new page gives the plan and all four numbers, that the models page is refused, and that a page signed in as somebody else is still refused. The earlier tests for the old page still pass.

## Seen before

- **Searched:** the reader, its parser, its tests and the design document for the page address and heading
- **Found:** none found; this is the first change to the page since the reader was written on 2026-12-01
- **Differs:** not applicable
