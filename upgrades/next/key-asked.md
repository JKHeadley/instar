# The settings reader keeps its thread between reads and asks the key store of the Mac far less often

## What Changed

Two reads after each other are answered by the same thread, and the settings are still read from the disk each time. After a changed file, a time-out or half a minute the next read starts a new thread. When the reader closes, its thread ends too.

## What to Tell Your User

A computer that runs an agent now does less work in the background: the settings are still read afresh, but the key store of the system is asked far less often.

## Summary of New Capabilities

None. This is a correction.

## Evidence

The server reads its settings again every few seconds. The secrets in them are resolved in a thread of its own. That thread was started for every single read and ended after it. The secret store remembers the key of its file for a minute, but only inside one thread, so that memory was always empty. Each read therefore started the key program of the Mac anew, several times a second on a computer at rest, and each start writes to the disk and wakes system services. One case finds three reads answered by one thread. Four more find the thread ended by a changed file, by a read that runs out of time, by its own half minute without any read, and by closing the reader. The first case also finds that the idle thread keeps no program from ending. On the release this change is built on, joined with the main line of that evening, 61 test files ran on Linux: 822 cases, none failed. Three of these files need a Mac to run in full; they ran there too, 40 cases, none failed. The changed test file and its neighbours, 8 files with 1175 cases, passed on Linux in a run before that. Without the change exactly the one new case fails and the other 7 of its file pass. Types of the whole program are green. The thread in these cases is a stand-in that counts its answers; no real key store is asked. The older cases use the real one with a key file.
