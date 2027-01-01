# Agents can check their time estimates, and reply checks keep a place

**Change class:** capability — ladder: not applicable: an optional record without an automatic decision, and two approved defaults of protections that exist already

These two small changes share no file and are tested together.

A cook notes when a dish was ordered and when it was served. Now the cook can also note when they start and how long they think it will take. After ten dishes of the same kind they see whether their guesses are usually too short. Nobody is hurried by it, and a dish without a note is served all the same.

A small car park has eight places. Delivery vans could fill all of them, and then the doctor found none. Now two places are kept for each kind of visitor, so the doctor can always stop. And a guard who was told that a car must stay no longer asks again every minute, but after half an hour.

To undo both, revert the change.

## Agents can compare order estimates with time to delivery

Your agent can look back at similar runs before it estimates a new order. A deadline tells it when a result is due. The estimate says how much time the agent expects to need.

When an agent starts an order, it can record how many minutes it expects the work to take. The server measures the time from that start until delivery. This includes waits during the work. Agents can still deliver without recording a start or an estimate.

A missing start leaves the duration unknown. The deadline never supplies an estimate.

The clock starts at the first recorded start for the final assignment. Work before that report is invisible. If a computer’s clock runs behind, its start time can precede the handover and inflate the duration. When two copies contain the same event, the first copy wins even if it lost timing details that the other retained. The report matches conversations. Different people or sessions in the same conversation can count together.

The report separates estimates recorded at the start from those added later. Both use the full time from the recorded start. Each category needs ten eligible comparisons in a group before it shows a median. A ratio of 1.5 means the work took half again as long as estimated.

To undo the change, revert it.

## Instar reserves reply capacity and retries vetoed cleanup less often

Instar reserves room for reply checks when background work fills the host. The overall default ceiling is still eight places. Either kind can use up to six places, so a seventh simultaneous reply check can wait until the configured timeout even when a place is free. The remaining places protect background safety work. No such wait was observed in the review.

After a cleanup is vetoed, the agent waits before checking again for the same reason. A changed reason can be considered sooner. Repeated vetoes are recorded in agent health. Owners who picked different settings keep them. These defaults do not require an owner to change settings. The reservation can be set to zero. Reverting the change and restoring the former settings or absence of settings restores the earlier behavior.

A vetoed cleanup waits before retrying with the same reason, and a changed reason can be considered sooner. The repeated-veto record is available in agent health. You can change both settings yourself.
