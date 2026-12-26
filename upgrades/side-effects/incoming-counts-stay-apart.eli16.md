# Incoming report summaries are counted and do not start repairs

Agents can pass reports about faults on to the people who build Instar. One installation collects them. Since the change that goes with this one, only a short summary is sent, and only with the owner's permission.

A summary says that something happened in one part of the program. It does not say what exactly. The collecting side treated it like a detailed report and put it into the list of faults that are to be examined and repaired. Nobody can repair anything from a summary, so such an entry only takes up room there.

From now on the collecting side takes over a summary as a count. It is marked as processed at once, so it starts no repair and opens no finished one again. Older versions may still send more fields. The collecting side does not take those over: it builds each entry itself from a fixed list of fields, and leaves out everything else.

A report that cannot be read was kept as a copy until now. Now only a fixed note stays, which says that one could not be read. The original is taken out of the inbox only after this note has been written. If that fails, it stays in the inbox and is tried again.

Reports that were written on the machine itself keep their full text and are worked on as before. Entries that were collected earlier are not changed.
