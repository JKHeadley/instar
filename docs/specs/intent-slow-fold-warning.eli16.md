# A slow request-ledger read now leaves a note

Each agent keeps a ledger of what its person asked for. To answer anything about it, the server "folds" the ledger: it puts its own records and its other machines' records together into one picture. That work runs on the same thread that answers every request, so a slow fold makes the whole server pause.

An earlier repair made the fold fast by reusing its last answer and skipping work it did not need. Until now, the only way to know that repair still held was for someone to time it by hand.

Now the server times every fold. When one takes longer than 50 milliseconds, it adds one to a counter, keeps the time it took, and writes one line to the server log. A fold that is fast, or that reuses its last answer, records nothing. Timing a fold costs two clock reads, and the note can never stop the fold or make it fail.
