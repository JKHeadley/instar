# Make a Held Answer Visible

Echo could say “I’m checking” and then appear to stop responding. The acknowledgment reached the conversation, so the existing silence monitor marked the user’s message as answered. If the outgoing message checker then rejected the actual answer, the monitor did not learn about that later failure. The sender saw an error, but the person could see only the earlier acknowledgment.

This change connects that rejected reply to the existing silence monitor. If no later real reply is delivered, the monitor sends a short notice saying an answer was held and has not been delivered. It waits its existing grace period, so an agent that immediately revises its answer does not generate a needless notice. Repeated rejected attempts share the same waiting record and do not continually restart the timer. The outgoing checker keeps its original authority; this change cannot approve or replay rejected content.

The observation follows the existing monitor’s enablement. It is live by default on development agents such as Echo, and respects an explicit off setting. It uses the conversation’s latest tracked request rather than claiming to match an answer to every individual question. A later delivered agent message settles that conversation-level record. That proves delivery, not that every part of the task was completed. Automated notices do not settle it.

The tests reproduce an acknowledgment followed by a rejected answer, check that a restart preserves the observation, and exercise both the HTTP route and native sending policy. They also check that a notice is sent once and that a later real reply closes the record. No constitutional files change and no operator engineering approval is required.
