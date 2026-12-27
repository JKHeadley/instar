# An unlock of 15 minutes survives a restart, until its own end

## What Changed

After a restart an open page keeps its unlock of the dashboard or of everyday answers until its original end.

## What to Tell Your User

A restart of your agent no longer ends the unlock of an open page. It stays valid until its 15 minutes are over.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: one unlock on a throwaway agent, one restart within the 15 minutes, one answer without a second question, and one refusal after the end. One real server is started twice on the same folder: 14 minutes after the unlock both permissions still work, after the end both are refused. A PIN that was changed or a phone that was removed while the server was stopped is refused. Single cases show a changed end, another machine, a clock set back, a damaged file and a folder that cannot be written. The file holds neither the token nor the PIN. Without the change nine of these cases fail: seven on their own comparison, one because the old server answers a request with 401 where 200 is expected, and one, on a changed file, with "ENOENT … unlock-proofs/dashboard-operator.json", because the old code writes no such file; that one makes no comparison.
