# Project drift checks notice edits made close together

A filesystem can give two different versions of a file the same timestamp. Instar now checks the contents before reusing a recent drift report. This keeps an old report from hiding a new edit.

For example, suppose a project check reads a file containing the letter A and records that the project matches its plan. A tool then changes A to B within the same clock tick. The file still has one byte, and some disks give both versions exactly the same modification time. The previous checker could return the earlier verdict. The updated checker sees the different byte and runs the usual content check.

The shortcut keeps a copy of one recent set of inputs, limited to one MiB of content. When that copy is unavailable, including just after a restart, the checker calculates the file fingerprints and can still reuse a matching report from disk. A project owner can continue to request drift checks the same way.

The regression tests cover two cases that are easy to miss. One changes a file while keeping its size and timestamp fixed. The other changes the caller's memory buffer after a lookup, checking that it cannot silently change the cache's copy.
