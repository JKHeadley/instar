# ELI16: the owner-dialog test stops waiting in real time

One test file checks how Instar answers the "this session belongs to another account" dialog. The answer re-reads the screen every 200 ms, and ten tests sat through those waits for real, about 22 seconds in all. Now the tests use a pretend clock that jumps forward by a fixed amount, so they finish almost at once and check exactly the same things.
