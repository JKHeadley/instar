# A computer can be brought to the release the leading one runs

## What Changed

The agent on the leading computer can bring one paired computer to its own release, without anybody going there.

## What to Tell Your User

If your agent runs on several computers, you can ask it to bring one paired computer up to the release running on the leader. Nothing changes until you ask.

## Summary of New Capabilities

- `POST /updates/apply/peer` with `{"machineId", "version"}`, on the leading computer only: one paired computer installs exactly the release the leader runs.

## Evidence

To be looked at in the first two supervised orders, one computer at a time: the installed and the running version there before and after, and the line in its log. The cases send the signed order between two simulated computers: only the leader that the receiver itself knows is accepted; another, an older and an unreadable version are refused; a repeat does nothing; the holds of the receiver stay in force, also with self repair switched off; a missing recent report refuses. Without the change five planned cases fail.
