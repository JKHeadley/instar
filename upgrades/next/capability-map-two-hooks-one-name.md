# The capability map tells two hooks of the same name apart

## What Changed

In the capability map (GET /capability-map and GET /capability-map/drift) a hook in hooks/custom that shares its name with one in hooks/instar now has the id hook:custom/NAME. Before, both had hook:NAME, and the check reported a change every time. All other ids stay. After the update the check may name the pair once if somebody asks before the server has saved the map at its start.

## What to Tell Your User

If you gave your agent a hook with the same name as a built-in one, its check for changed parts no longer reports a change that never happened.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, outside the test runner, with two made-up hooks of one name and no edit: the old mapper reported a change at every check, the new one none. Six new cases with real files. Four are planned to fail without the change: with nothing edited the check reports nothing and each hook has its own id; the order in which the two are read does not matter; a real edit names the hook that was edited, and only that one; and when the own hook is removed, only that is reported. Two are controls that pass before and after: a hook whose name is there once keeps its id, and a finished proposal that names the hook still belongs to the own one.
