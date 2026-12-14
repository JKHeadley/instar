# ELI16: the config-reader test stops waiting out two real 5-second timeouts

One test file checks that reading Instar's settings gives up cleanly when the disk hangs. It made the disk hang on purpose and then waited the full 5 seconds for real, twice. Now a pretend clock jumps past those 5 seconds once the hang has started, so the file finishes about 10 seconds sooner and checks exactly the same things.
