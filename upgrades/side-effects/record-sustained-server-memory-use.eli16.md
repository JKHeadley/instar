# The health list shows when server memory stays high

A brief spike in memory use can pass between checks. If the server is still using too much memory at the next check, your agent now has a record to consult.

On computers with resource sampling enabled, the agent compares the memory held by the server itself with the smaller of 8 GiB and one third of the computer’s physical memory. Two readings in a row above that limit produce one entry. It gives the time of the first high reading, the amount held at the second and any measured increase in memory used by JavaScript.

A missing reading cannot show that memory use has fallen. A reading at or below the limit marks the entry resolved. While memory stays high, newer entries can push this one out of the visible list; it normally stays open in the stored history, which also keeps a limited number of entries. You receive no message and the server keeps running.

To undo the change, revert it.
