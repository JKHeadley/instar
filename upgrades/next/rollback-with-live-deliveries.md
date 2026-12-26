# Going back to the previous version works while messages are being delivered

## What Changed

Records of messages on their way to a Codex session outlast an update. As long as there were any, going back to the previous version was refused, whatever the two versions had in common, and on a busy machine there are always some. A manual rollback request now looks at the built code of both versions that handles those records. If it is the same, the previous version is put back from the copy on the same machine. If not, it refuses as before and names the file that differs. A rollback that starts by itself after a crash stays refused while there are such records.

A rollback also no longer trusts a record that is out of date. When a newer version had been installed another way, the record still named a much older version, and the rollback would have gone back to that one. A manual request now goes back to the copy that is really kept beside the install; a rollback that starts by itself does not happen then.

## What to Tell Your User

If an update causes trouble, you can ask me to go back to the version I ran before even while messages are being delivered, as long as both versions handle those messages the same way. If they do not, I say which part is in the way. This is tested, but no running machine has gone back this way yet.

## Summary of New Capabilities

- Going back while messages are being delivered, when both versions treat them the same.
- A refused rollback names the file that differs.

## Evidence

The comparison was measured on 25 December 2026 on seven released versions from 1.3.2514 to 1.3.2601, six neighbouring pairs: three count as the same; one is refused because its delivery code really changed; two are refused because a long function that also handles deliveries changed elsewhere. Tests cover both sides, including a change to nothing but the check before a delayed key. No rollback on a running server has been done with this change yet.
