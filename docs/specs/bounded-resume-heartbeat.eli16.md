# Keep a slow transcript check from freezing the server

The server periodically checks whether active conversations still have a transcript it can use to resume them. Some transcripts are stored in model account folders outside the agent's own state directory. A file check can take longer than expected. If that check runs on the server's main thread, requests from other people have to wait for it to return.

This change moves the heartbeat's transcript checks off the main thread. The heartbeat gives itself a short deadline. If the filesystem has not answered by then, the server keeps the existing resume record and continues with other checks when it has room. It keeps track of underlying checks until they finish, so a stalled path cannot cause a growing queue of filesystem work. A late result cannot replace a newer conversation record.

The server also records unusually slow synchronous checks in three other timer paths, using its existing diagnostic journal. Each entry says which callback ran, how long it waited and a limited description of the path. It leaves out the full path and anything read from the file. This gives the next stall investigation a way to name the slow operation. The M5 capture established that a timer was in a synchronous file check. The exact callback still needs evidence.
