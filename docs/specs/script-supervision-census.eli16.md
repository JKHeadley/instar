# Scheduled scripts can recover when their history grows

Some regular checks are designed to run as small scripts. Before running one, the scheduler compares its run history with a separate supervision record. On the Studio, the history grew past the number of rows that check could read. From then on the scheduler could fall back to opening a Claude session even for jobs meant to run as scripts.

The repair reads a consistent part of the history in small batches. It checks relevant script runs against the supervision record. If the history changes in a way that prevents a reliable check, the scheduler records a clear skip and can try again later. A deliberate choice to run a job as a session still works as before.

The Mini passed the boundary and lifecycle tests, including an interrupted run and a history row that finishes writing during a check. The fix requires no live history cleanup. A separate repair will address safe archival for the growing history.
