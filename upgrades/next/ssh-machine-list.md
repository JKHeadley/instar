<!-- bump: patch -->
# SSH between machines reaches only machines on a written list

## What Changed

The login between the machines of one agent now needs a written list of machine ids, `multiMachine.mutualSsh.machineIds`, with both ends on it. Without a list, or with a broken one, no pair is formed and no new key is given, also in practice mode; a key that is there from before stays, and the status names its machine. A key that was proven stays when the server stops or restarts. It goes when its machine is revoked, when it is written off the list, or when `multiMachine.peerExecution.enabled` is set to false. A missing machine registry removes nothing, and neither does a list with a blank id, a stray space or anything that is not text in it. The status names machines that hold a key without taking part.

## What to Tell Your User

If you use your agent on several computers: it logs in only between computers that stand on a written list, and that way in stays open when one of its servers is down.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on one machine on 25 December 2026: the feature is in practice mode, no login key was written, and there is one switch for all paired machines. The removal of the keys at each start and stop was read in the code by two readers, and is shown by tests on real key files.
