# Machines give up a conversation less readily (plain-language overview)

When one agent runs on several machines, one machine holds the "lease": it is the one that listens for new messages. In each conversation, one machine is also the "speaker" that answers. Both can move to another machine when the current one seems to have stopped working. Moving them too eagerly causes trouble: messages answered twice, or a conversation bouncing between machines. This change makes two of those moves need better evidence.

First, the lease. A check looks for a machine whose message listener seems stuck, and if it stays stuck, that machine gives up the lease. The check reads a small status file the listener writes. If that file did not exist at all, or the feature that writes it was switched off, the check read "no file" as "stuck". Now "no file" means "cannot tell", the check skips, and the machine keeps the lease. When the file exists and the feature is on, the check works exactly as before, and a test covers that.

Second, the speaker. A setting (off by default) lets another machine take over speaking when the usual speaker looks dark. Before, one dark check was enough. Now the speaker has to look dark on three checks in a row, spread over the normal waiting window. One live check resets the count. Tests cover both a short dark spell (the speaker keeps the voice) and a long one (another machine takes over, and exactly one machine speaks). With the setting off, nothing changes.

These were built and reviewed on 8 December in a larger batch that never reached the main code; this rebuilds just these two. Undoing it is a single revert.
