# Most skills stand in the list by name only

## What Changed

New agents, and existing ones with their next update, list most skills by name only (skillOverrides in the Claude settings). A mark in the config keeps it to one time.

## What to Tell Your User

My sessions start lighter. All my skills are still there and open by their name. If you want to see the description of one in the list again, tell me.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two pairs of fresh sessions of a test agent, same question, same minute: 62,763 tokens in the first request with all descriptions, 55,726 with this list, the same in both pairs. Before that, two fresh sessions side by side, with and without descriptions, opened the same right skill in eight tasks, one run each, one task asking by name. Cases: the names are written once and a second update changes nothing; what the owner had set stays, also "on"; what he takes out later does not come back; his own skill keeps its description; files that cannot be read stay as they are; a description that forbids something is not shortened; settings that are a link stay a link; a new agent has the names from its first start, and a skill that nobody may start by hand keeps its description there too.
