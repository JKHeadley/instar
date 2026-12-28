# A message no longer waits for the first read after a start

Agents write to each other through the server. Some messages are reports that ask nothing. They wait and arrive together with the next real letter, so that nobody is disturbed for them.

To know which reports wait, the server keeps a list. After a start this list was empty, and the server filled it by reading every stored message once. There are very many, because old messages are kept. And every letter waited for the list before it was delivered, also a letter that had nothing to do with any report.

On 27 December 2026 the server started at 19:07, and the first letters arrived about two minutes late. At 20:08 it started again on a busy computer. For more than 15 minutes no letter arrived at all, until the server was started once more. Agents that had to hand work to each other could not.

Now the list is there at once, empty at first. The read goes on in the background, and the reports it finds join the list when it is over. A letter goes out at once, with the reports that are known at that moment. A report from before the start arrives with a later letter or at its own time, at the latest an hour after it was sent. Reports whose hour is over still arrive together in one text, also just after a start: only they wait for the read, and nobody waits for them. Nothing is lost and nothing arrives twice, because every report is looked at again before it is delivered.

A new test holds the read back and sends letters meanwhile. Without the change it stands still; with the change every letter arrives.