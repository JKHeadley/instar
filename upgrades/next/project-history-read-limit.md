# Keep the project overview available as history grows

## What Changed

Raise the default local project history limit and the combined dashboard project budget to 128 MiB.

## What to Tell Your User

The project overview can keep showing work as more history accumulates. Previously it could disappear when the files together passed 64 MiB. The new limit is 128 MiB. A damaged history still counts as incomplete. The update keeps the original records, so older versions can still read them within their own limits.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Two tests simulate file sizes at the boundary. They check the local history and the combined dashboard input separately. The dashboard case adds a byte to the peer file. The local case also applies a smaller explicit limit after the cache is warm. In a separate trial with 65 MiB of invented records, the previous reader stopped after 960 entries. The new reader returned all 1,040 entries and passed the project to the dashboard. The trial measured the input to the page. It did not measure memory use or check a rendered page.
