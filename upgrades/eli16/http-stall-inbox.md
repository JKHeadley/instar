# Keep the server available while it opens the message inbox

Opening the inbox makes the server read all stored messages so it can sort and filter them. On a machine with thousands of messages, slow disk reads can keep the server from responding to other requests. The inbox now reads the files in small asynchronous batches so the server can answer health checks and other requests during the scan.

The server also keeps the last 128 starts for the routes being investigated. An authenticated health request can show which route started and when. The trace stays on the machine and resets when the server restarts. It records route names and timing without storing message contents, credentials, or raw query values.

No archive step is needed to use the fix. The inbox still searches the same store and returns the same filters, sort order, and pages. The trace will help the next time a monitored route stalls on a server that recovers without restarting.

If an envelope file cannot be read, the inbox still returns the messages it could open. The server logs how many files it skipped. It repeats the warning only when the count changes or a clean scan ends the episode.

The request trace is an optional part of health. An ordinary health check or a caller without tracing wired still gets its usual result.
