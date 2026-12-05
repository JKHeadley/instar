<!-- bump: patch -->

## What Changed

A dormant recorder can help identify which Studio server operation was open during a stall. It records timings and fixed labels in a private local file when an incident owner explicitly arms a reviewed build. The capture stops on disarm, expiry, a size limit, or a write fault.

## What to Tell Your User

Normal operation does not start a trace. In an approved troubleshooting window, the recorder can correlate slow server calls with separate health checks. Message contents and other private input stay out of the trace file.

## Summary of New Capabilities

An internal, default-off incident timing recorder is available for an approved Studio investigation.
