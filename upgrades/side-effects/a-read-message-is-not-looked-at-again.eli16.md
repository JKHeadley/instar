# A read message is not looked at again

The sessions of an agent send each other messages, and the server keeps each one as a small file. Sometimes a message does not arrive. So every 15 seconds the server goes through its files and looks for messages that must be sent again.

On one of our machines there are now almost 154,000 such files, and about 15,000 more come every day. Nearly all of these messages were read long ago. The server still asked for the time of every single file, every 15 seconds. That took four to six seconds of computing each time, so the machine spent up to a third of one processor on it, all day long. While part of this runs, the server cannot answer anybody.

It is like a postman who opens every letter box in town four times a minute, also those of letters handed over last month.

A message that was read stays read. The table of allowed steps has no way out of that state, and a new test holds that. So the server now remembers which files hold a read message and passes them by. All other messages, those waiting, delivered but not yet read, or failed, are looked at exactly as before.

A round now takes about half a second. If a file disappears, its name is forgotten in the next round. After a restart the server has to open every file once, as before, because the names are kept only in memory. To undo the change, revert it.
