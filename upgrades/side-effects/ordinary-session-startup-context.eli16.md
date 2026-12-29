# Give ordinary sessions their startup context

When an ordinary agent starts, it can now see the short setup summary that development agents already use. This gives it information it can look up locally before it asks you for details again. One invented-key test added 620 characters to the startup context. A real session can have more or fewer facts and names. The list shows stored key names and excludes credential values. If the settings cannot be read, the inventory stays out and the session continues. An agent you previously switched off stays off, including after an update. To switch this rollout off on affected agents, set session context to false, keep any pre-existing explicit choices, and verify the setting at the next session start. A saved enabled value can survive a code revert, so the setting itself matters during rollback.

To undo the change, revert it.
