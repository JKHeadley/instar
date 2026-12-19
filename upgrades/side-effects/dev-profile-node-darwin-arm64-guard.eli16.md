# The profiling command asks before it risks crashing a server on Apple Silicon (plain-English overview)

**Change class:** correction — corrects: observed: feedback item feedback-4a1fdfc2-f88d-43fe-895e-ecb61db4855a (instar dev:profile-node, the documented way to CPU-profile a live agent server, reportedly killed the server with SIGILL on SME2-capable Apple Silicon while the embedding model ran: the V8 sampler signal landed in onnxruntime SME2 kernels), first fixed in PR #3432 and re-cut on main 7ebf6d92 — surface: instar dev:profile-node on Apple Silicon

Instar has a command that measures where a running agent server spends its time. Someone reported that on newer Apple Silicon Macs, M4 and later, it can crash the server it is measuring. The measuring tool interrupts the server many times a second. If one interruption lands while the server is running its built-in language model, the chip rejects an instruction and the server dies.

With this change the command stops before it touches the server, and explains the risk, when it runs on the Mac's own Apple Silicon version of Node. One gap remains: a copy of Node built for Intel and running under Rosetta reports itself as Intel, so the check does not run there, even when the server being measured is a native Apple Silicon one. Adding --force runs it anyway, for example on an older chip or a process that does not run the model. Linux and Intel Macs are unchanged.

## Seen before

- **Searched:** the profiling command's history and open pull requests (18 Dec 2026).
- **Found:** PR #3432 (18 Nov 2026), the same fix written by the feedback executor, never landed; the profiling command itself came from #730 (June 2026).
- **Differs:** nothing on main guards the profiler today.
