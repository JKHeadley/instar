# Checking what the job history remembers

A scheduled check sometimes lost its connection and stopped before finishing. The saved history still said it had succeeded. That could lead someone to rely on work that never finished. An earlier fix made the scheduler recognize those interruptions.

The scheduler keeps both a current status and a history of past runs. A test that reads only the current status could miss a mistake in the history. The two existing tests now open the saved history again, just as a fresh reader would. One checks that a failed session shows a failure. The other checks that a session that finished normally still shows success. Both check which session the record belongs to. Otherwise, a successful result from an earlier run of the same job could hide a new failure.

This only changes what the tests check. It leaves old records and running schedules alone.
