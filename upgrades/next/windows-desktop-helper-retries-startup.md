# Windows remote desktop can recover after a failed start

## What Changed

The Windows desktop installer can make up to three attempts. It reports whether the helper answered, reported a locked screen or has yet to answer after a confirmed start. If none of these happens, it returns the last failure for diagnosis.

## What to Tell Your User

If you already use remote desktop on Windows, a temporary startup failure can now clear on its own. You can leave your settings alone.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Without the repair, ten planned cases fail. The installer gives up after a temporary failure and misses the expected sequence ending in a scheduler error after repeated failures. It misses late replies and locked screens. It cannot detect a running task after a lost confirmation, keep a confirmed start pending through later failures or check again on a silent running helper. It also misses the final check after a long first attempt, the time check after a slow reply and the decision to skip replacement after slow preparation. The tests run the installer with stand-ins for Windows commands, the clock and the helper. They compare the order of calls, exit status, reported state and error classification. They do not measure real startup time.
