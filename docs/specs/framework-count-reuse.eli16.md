# Checking framework names with fewer repeated scans

A development test counts places where code names a particular framework. It uses two different counters so that a mistake in one can be detected by the other. Four checks used to repeat that work five times in total.

Now each counter reads the source once when a check first needs it. The checks still compare the two results, inspect the saved limits and run the command separately. The results stay inside this test suite. No settings or stored data change.
