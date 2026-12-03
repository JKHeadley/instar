# An agent is told when an app message may be a repeat

## What Changed

When the phone resends an app message because it lost the first answer, and the resend reaches a second machine after a takeover, that machine hands the message to the agent again. The stored records cannot prove the agent acted on the first hand-off, so the message is still passed on: nothing is dropped. What is new: when the records already show an earlier hand-off (delivered, or unconfirmed), the session receives one server-written line inside the conversation tag saying the message may be a repeat, when and by which machine it was handed over, and what to do: "If it was already done, say so and do not repeat it. If it was not, do it now." The line is never stored and never changes what the phone or the console shows. Dev-gated (`multiMachine.appSendRepeat.line.enabled`, omitted in config): live on development agents, off on the fleet until a live two-machine proof passes (spec: docs/specs/app-send-replicated-repeat.md).

## What to Tell Your User

Nothing yet for most agents: this runs on development agents first. It warns, it does not stop the duplicate: after a change of machine the agent is told that a message may be a repeat, but it can still receive it twice, and it can still act twice if it does not check. When it reaches everyone, a message you resend from the app after a machine change reaches the agent with that note, so the agent checks before acting again, and still acts if the first try never ran.

## Summary of New Capabilities

- A possible-repeat line in the tag of an app message whose earlier hand-off is on record (send route and owner forward), on development agents.
- Feature evidence rows under `multiMachine.appSendRepeat` (handed-off-with-line, handed-off-no-line, stored-without-delivery) to measure how often a resend finds an earlier record; each row says whether the earlier delivery was recorded by another machine (`deliveredElsewhere`), the size of what a later suppression would remove.

## Evidence

- `tests/integration/q4-same-id-real-router.test.ts` (real SessionRouter, deliver handler, lease gate, drain runner and ownership move between two machines): the resend on the second machine carries the line exactly when the first machine's delivery replicated first; no line when nothing or only the message replicated, with the switch off, for a new id, for the same id twice on one machine, and for a message saved but not routed. 8 of 8 pass.
- `tests/unit/app-send-repeat-note.test.ts`: wording, placement inside the tag in the short and the long-message form, the 500-character choice unaffected, imitation text kept outside the tag, cleaned and capped machine names. 12 of 12 pass.
