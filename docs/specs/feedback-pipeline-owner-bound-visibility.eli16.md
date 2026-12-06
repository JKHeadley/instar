# Feedback pipeline work items are owner-bound: the plain version

**What this is about.** Instar collects problem reports that agents send in from many people's machines. The feedback pipeline groups them and turns the important ones into work items, small tracked tasks in the agent's plans list. Today those work items have no owner written on them. Anyone who can open the plans list can see them, and nothing checks who should.

**Why it matters.** On Echo today, only Justin and the agent itself can open the plans list, so nothing has leaked. The problem is that the protection comes from who happens to hold the keys, not from the work items themselves. Instar has a rule that every record belongs to someone and is private to them unless they choose to share it. These work items break that rule. If the pipeline later runs on an agent with a team, or if a teammate is ever given access to the plans list, these tasks would show up for people they were never meant for. Their text also comes from other people's reports.

**What the fix does.**
- Every work item the pipeline creates gets its owner written on it: the agent's verified owner, the same person the phone app recognises. It is also marked private to that owner.
- If the agent has no verified owner, the pipeline holds the work instead of creating a task nobody owns.
- Every place that shows work items uses one shared check: the owner and the agent see everything, and anyone else sees only what the owner has shared with them. Someone who is not allowed sees nothing, not even that the item exists.
- Sharing more widely needs the owner's own signed action. The pipeline can never widen it by itself.
- The pipeline is not allowed to switch on outside a development agent until this check is in place.

**What it doesn't change.** Ordinary work items that people or the agent create by hand keep working as they do today. Only pipeline-created ones become owner-bound. Undoing it is one revert, because the new fields are optional.

**What needs deciding.** Nothing needs Justin. This is a design, written down before the pipeline is ever allowed to run on agents that are not development agents. It will be built and tested in all three test layers before that happens.
