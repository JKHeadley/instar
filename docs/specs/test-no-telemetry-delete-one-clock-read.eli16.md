# Tests stop deleting real telemetry records, and stop tripping over a clock tick

Some of our tests turn telemetry off for a pretend install. Turning it off sends a signed "delete my records" request to the real telemetry service, and these tests really sent it, up to four times per run. Now a stand-in answers instead, and the tests check that the request would have gone to the right address with the right signature, and what happens on success, on a server error, on a dropped connection, and when there is nothing to delete.

Two other tests sign a short "I am here" message that may live at most 60 seconds. They read the clock twice, once for the start time and once for the end time. If the clock ticked one millisecond between the two reads, the message lived 60.001 seconds and was refused, so the test failed for no real reason. They now read the clock once.

No product code changes. Only tests change.
