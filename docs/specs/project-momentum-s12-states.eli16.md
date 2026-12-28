# Project Momentum, Part 12, in plain words

PR #4120 adds wait and drift labels, evidence freshness, and repeat-wake pacing. It starts off by default. The owner cards, requests and automatic fixes described below belong to the follow-up, PR #4132.

## What this is

Momentum watches every project and nudges it when it stops moving. Parts 1 to 9 built the watching and the nudging. Part 12 is about what the Chief of Staff and the owner actually see, and about six cases where Momentum still gets in the way or lets time slip.

## What changes

**When everything is legitimately waiting, the project isn't called stalled.** If every step a project could do next is held by a wait the judge checked and found real, the Chief of Staff sees "moving, all steps waiting", and doesn't restart it for nothing. A wait only counts if the judge found it real. It stops counting after a few days, so a project can't hide a stall behind waits it made up itself.

**The owner only gets a card when they really have to act.** A wait that says "the owner must do this" goes anywhere only after the judge has checked the wait is real, and has checked what access the agents already hold on every machine: browser sign-ins, the names of stored credentials and the capability list. If a machine is asleep, its last-known list is used once it has been away for six hours. Approvals (spending, accepting terms) and requests for a credential never become a Momentum card. They go straight to the Chief of Staff agent, within minutes, as a typed request. The Chief of Staff already applies the owner's standing rules, such as the daily spending allowance, handles what it can itself, and asks the owner with Face ID or a secure credential drop only when it really must. Momentum's own cards are only for one thing no agent can do: a physical or personal step, given as one clear instruction with a Done button. A card never sends the owner to the dashboard. After the owner acts, the wait ends as soon as a check confirms it, and the project carries on at once, even if it was nudged earlier that day. One project has at most one card, the same ask can't be reopened within a day, and a sleeping machine never closes a card that's already open. Problems that agents should sort out among themselves, such as a fix that couldn't be routed, also go to the Chief of Staff agent, never to the owner.

**A wait an agent could fix right now doesn't just sit there.** This comes from the owner's case study. The Windows app sat waiting 12 hours for a safety step that took 15 minutes once someone asked. Now, when a project is waiting, the judge also asks whether an agent could fix the cause right away, for example by booking the shared machine, asking the session that looks after that machine, or doing a small setup step itself. Anything that touches security settings goes to the Chief of Staff instead. If it can, the project is nudged straight away with that exact step. This nudge is never held back by the restart wait, even if the project was already nudged earlier that day. Any request to another session is sent as a fixed, tracked handoff, not as free text. The safety step is never skipped: the blocked work stays blocked until the fix is confirmed, then it goes ahead. Such a project shows "held: fix in progress", never "nothing needed".

**Old answers don't look fresh.** When a wait can't be checked, its steps show when it was last really verified. After three failed checks in a row, they show "unknown", and the Chief of Staff gets one note.

**Busy on the wrong thing is called drifting.** If a project is busy with work that isn't any of its steps, while its real steps sit still, it's labelled drifting, not stalled. Chat text never counts as work.

**A second stall on the same day is nudged within an hour.** Before, after a project made progress and then stopped again, its next nudge could wait a full day because of the Chief of Staff's pacing. Now, after real progress on the project's own steps, the wait before the next nudge is one hour. Each piece of progress counts once, from when it was first seen, so the same change can't shorten the wait twice. These shortened waits are capped at ten a week; after that the project just goes back to the normal wait, and is never paused for being productive. Busy work on other things doesn't count. The Chief of Staff agreed to this change. Repeated nudges without progress still slow down and stop exactly as before.

## Safeguards

Everything stays switched off until Momentum is switched on. The judge's answers can only release a wait and nudge through the existing path, which already respects pauses and any limits that apply to that project. The owner never gets a card the judge couldn't confirm.

## What the reader needs to decide

Nothing. The pacing change was agreed by the Chief of Staff. The owner-facing choices (what access is checked before an ask, and what a card looks like) follow the owner's own rules for cards: real asks only, one tap, never the dashboard.

## Note added with S10 (29 November)

S10 adds one more pacing rule beside this slice's hourly floor. While a session keeps making ordered progress, it can be nudged again at each turn end, up to 24 times a day, outside the floor's weekly budget. The Chief of Staff still makes every pacing decision, and each nudge records which rule allowed it.

A stalled project using Momentum gets another try after half an hour. The following waits are one hour, two hours and then four hours each. Only a wake that arrived counts. At three the Chief gets one private notice. You do not need to unblock the project. Verified progress starts the sequence over. If you paused the work or it is waiting for something specific, that still comes first.
