# Why a Check May Wait for Disk Space

A testing machine can have enough room for one run and still run out of room during the next one. People starting checks by hand already allowed for two runs in a row. The automatic scheduler could start a check without looking at the space left on the disk.

The machine that manages the queue now checks the disk where it prepares test files. If there is too little room, the change keeps its place. Another eligible machine can still take it. The scheduler checks again on its next pass, so nobody needs to submit the same change twice. A check that has already started keeps running.

The scheduler also waits if it cannot measure free space. Its log distinguishes a low reading from a failed measurement. If the machine keeps waiting, look at the latest reason and the minimum recorded at startup. Freeing space or restoring access to the disk lets the scheduler try again. Other scheduling rules still apply, so a full disk is only one possible reason for a wait.
