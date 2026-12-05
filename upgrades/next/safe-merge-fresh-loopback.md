<!-- bump: patch -->

## What Changed

Safe Merge opens a fresh connection for each local verification read. This avoids a false refusal when GitHub queries take longer than the local connection's idle timeout.
