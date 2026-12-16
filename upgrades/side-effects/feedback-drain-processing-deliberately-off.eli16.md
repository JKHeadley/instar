# No false alarm when feedback processing is switched off on purpose (plain-English overview)

**Change class:** correction — corrects: observed: on 15 Dec 2026 the Laptop raised the FeedbackFactory.drainPosture degradation 'drain posture unavailable: initialization-failure' while its feedback processing was switched off on purpose, so a chosen off-state read as a fault and the feedback-factory-process job failed — surface: src/feedback-factory/drain/FeedbackDrainPosture.ts resolveFeedbackDrainPosture and its AgentServer boot call

The agent's feedback pipeline has a stage that needs another stage, feedback processing, to be running. On the Laptop processing was switched off on purpose, and the dependent stage then reported itself as broken, raising a warning and failing its scheduled job each time. Now, when processing is switched off deliberately in the settings, that stage simply reads as off. A real failure still raises the warning as before.

## Seen before

- **Searched:** the feedback drain's status code and its test.
- **Found:** none found for this case (searched 15 Dec 2026); it already tells a deliberately quiet fleet agent from a broken one.
- **Differs:** this covers a development agent's own choice to switch processing off.
