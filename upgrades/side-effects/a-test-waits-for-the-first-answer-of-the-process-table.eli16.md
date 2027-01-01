# One test waits until the computer has answered before it compares

When a person stops a session, the commands that the session had started are ended too. For that the program first reads the list of everything that runs on the computer. It allows a short time for it, 1.5 seconds for each step, because nothing else can go on in that moment. When the time is up, it says "I could not read the list" and ends nothing.

One test checks this with real small programs. On 1 January 2027 it failed in a full test run and passed, unchanged, at the second try. The list could not be read at that moment, and the test did not expect that answer.

The likely reason is a check that macOS makes the first time a new script is started. The test writes a new script each time. This is likely and not proven, because the run did not keep the time of this one file.

Now the test uses our shared helper for such scripts, which avoids the check. It also asks again until the list could be read. After the first unsuccessful read it allows 20 seconds for retries; a read already in progress can still finish successfully. If there is no list after that, the test still fails and says so. Everything it compares is the same as before, and nothing changes in the program itself.