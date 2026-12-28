# A project chat opens its Metrics page, and an agent keeps its writing guide at hand

**Change class:** correction — corrects: observed: on 27 December 2026 the strip at the top of a project chat showed only the first app, so a second one hid the Metrics page or the page hid the app in use; on 27 December 2026 an agent could lose the reminder about the writing guide when a long conversation was shortened, and a Codex or full Claude installation could lack the guide or the line that points to it — surface: the strip at the top of a project chat in the browser and the instructions an agent reads, and its local messaging reference

These two small changes share no file and are tested together.

If a project has an app of its own and the Metrics page, the top of the chat now shows both buttons. Before, one of them hid the other.

Your agent has a short guide on how to write clear messages. It now finds that guide also after a long conversation was shortened, on every kind of installation.

To undo both, revert the change.

## A project chat opens its Metrics page beside its own app

The chat displayed only the first available app. A second app could hide the dashboard, or the dashboard could hide the app already in use. The top of the chat keeps the existing Open button and adds Metrics beside it when both apps are available. On a narrow screen the app name can wrap. The link needs the Metrics page and its attachment to a project; both landed before this change. This change does not grant access or change which apps are attached.

If the projects read fails there is no new link. An app without an allowed destination cannot be opened. A failed record of a tap does not stop navigation. The browser uses the app list for the open conversation only. It chooses a second action by the built-in app identifier and uses the same destination checks as the first action.

The model cases put the two apps in both orders. A pending summary without a reason still says the board is loading. Only an explicit explanation from the server can establish that there has been no measurement.

To undo the change, revert it.

## A short reminder points to the messaging guide when needed

When a conversation resumes after a long exchange, the agent can find the same guidance on writing a useful reply without loading the entire guide into every conversation.

An agent could lose the reminder when a long conversation was shortened. A Codex installation could have the file without a pointer, and a full Claude installation could lack the guide. One line points to the guide for Telegram and Slack. The agent reads the guide on demand. Setup and updates put it in the reference file and replace older wording in place.

The reminder helps the agent find the guidance. Its presence alone cannot guarantee the quality of every message. The guide gives writing advice. It does not change delivery permissions, start a conversation or send anything on its own.

Each installation keeps its own copy. Both Claude layouts and Codex receive the same reference on update. The existing permissions and ownership checks still apply.

The cases cover fresh and updated files and short recovery output with and without a saved packet. Design Standards checked the installed wording and verified that repeating the installation left one guide with its neighbours intact.

To undo the change, revert it.
