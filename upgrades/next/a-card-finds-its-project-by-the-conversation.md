# A request card finds its project by the conversation

## What Changed

A new request card finds its project the way the Work page does: by the conversation, in the list of checked projects and in the projects registry. The name on a card comes from the same place. Closing one goal of a conversation no longer hides the project while another goal is open; a goal that was finished earlier does not count.

## What to Tell Your User

Your request cards now show their project more often. And a project stays on the Work page until its last goal is closed.

## Summary of New Capabilities

No new route or setting. `GET /work/projects` and the cards now agree about the project of a conversation.

## Evidence

New assertions in three existing test files and one existing end to end case. They cover: a goal under another active one is no second project; closing one of several goals leaves the row, closing the last takes it away; a goal finished before the closing does not count and one finished at the closing does; and through the real server a new card stands under the project of its conversation.
