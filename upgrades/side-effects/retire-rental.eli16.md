# Keeping the test queue moving after a failed rental

Two computers can share the tests for a change. One gathers their results and sends a signed report. When the program gathering those results stopped early, it sent a signed error instead. The computer managing the queue kept asking for a report that could never arrive. It showed the job as running even after the worker had stopped. Other changes had to wait.

The queue manager now checks who sent the error, which job it belongs to and whether the worker has finished. Once those checks pass, it releases the reservation and keeps the change eligible for its own regular test run.

For example, if a worker finishes half the tests before the program stops, the change still needs a full pass. The error cannot count as a pass or let the change land. The fix keeps other changes moving while the team investigates why the program stopped.
