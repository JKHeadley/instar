# An archived project no longer makes a conversation ambiguous

## What Changed

In GET /chief-of-staff the list projectCoverage no longer counts archived projects when a conversation has another project. Title, ids and disposition come from the projects that are left. A followed conversation whose projects are all archived still lists them.

## What to Tell Your User

When you archive an old project and start a new one in the same conversation, the overview shows the new one and no longer asks which of them is meant.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with made-up projects: two archived and one new project were called ambiguous before, and are shown as the new project now. Five new cases. Three are planned to fail without the change: two archived projects and a new one; a followed conversation, and the root conversation, with an archived and a new project; and a followed conversation whose projects are all archived. Two are controls that pass before and after: two projects that are not archived are still a question, in each of six states, and a conversation with one archived project is listed only where it is followed.
