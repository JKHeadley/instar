My machines share one set of conversations. Before a machine may take part, every machine signs a small confirmation, and each keeps a copy of all of them. If a confirmation is missing, sharing really is waiting, and a fault report says so.

Once all are there, the server still sends the set around again from time to time, so that a machine that was asleep can catch up. That is only upkeep. But when a machine did not answer the repeat, the server wrote the same fault report as for a missing confirmation. The list of faults holds 100 rows. In six hours at least 26 of them were this one false report, and real faults were pushed out.

Now the server knows which of the two it is doing. A failed first delivery is reported as before. A failed repeat writes one line in the log, with the machine and the reason, once a day for each. The server keeps trying as often as before.
