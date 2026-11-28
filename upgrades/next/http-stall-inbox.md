# Inbox reads leave the server available

The message inbox now reads its stored envelopes in small asynchronous batches. Other requests can continue while the inbox waits for disk, including health checks that help the machine decide whether it should keep serving.

Authenticated health diagnostics can report recent starts for selected routes after a stall. The trace stays in memory on the serving machine and contains no message contents or raw query parameters.
