# Local Verify semaphore capacity reads

## What this is about

A test machine runs only a few big test runs at once. A small shared record (the semaphore) says who holds a test slot right now and how many slots there are. It also keeps a log of past decisions, such as "this run was skipped because the machine was busy", so a person can later see why something waited.

## The problem

Local Verify asks two quick questions often: "are other test runs holding slots on this machine?" and "how many slots are there?". To answer, it asked for the semaphore's full status. The full status also reads the last 50 lines of the decision log and the newest older log file. Those reads happen on the server's main thread, and the answers to the two questions never use them. On a busy machine that is wasted disk reading, repeated many times.

## The change

The full status can now be asked for without the log. The two Local Verify checks use that quick form, and the slot count is read straight from the settings it comes from. The answers are the same numbers as before. The diagnostic screen still asks for the full status, so the history is still there for people. The rules that decide when a test run may start are not touched. (The machine-load report already got its own quick read on 10 December; this does the same for these two checks.)
