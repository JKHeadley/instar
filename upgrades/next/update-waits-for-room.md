# An update waits when the disk is too full for it, and the status says why

## What Changed

An update asks for free room before its download. Too little means that it waits, and the status names the free and the needed room.

## What to Tell Your User

If the disk of your computer is almost full, your agent no longer starts an update it cannot finish. It goes on with the version it has, and its status says how much room is free and how much is needed. As soon as there is room, the next ordinary look installs the update.

## Summary of New Capabilities

The update status names too little disk room as the reason for a waiting update.

## Evidence

Before this change nine cases failed: npm started although one byte was missing, an update that was cut off was not put back before the wait, repeated looks did not stay quiet, the refusal was announced as a broken release, an exact version was counted as failed, the test line was paused and drained for nothing, room lost in between was counted as a failed repair, and two answers of the server did not name the reason. Exactly enough room and a disk that gives no answer passed before and pass now. Cases with an invented amount of free room: one byte too little, exactly enough, no answer from the disk, room that comes back, room that is lost between the check and the installation, and an update asked for by hand, with the running version unchanged.
