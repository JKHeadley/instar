# Keep imported memories when the database needs repair

The server keeps a notebook of changes so it can put memories back after a failure. It used to record how many facts an import added without recording what they were. In a test with two facts, one typed and one imported, only the typed one came back.

The repair records each new fact and link during import. It checks an existing database once for missing journal entries. It records removals too, so an erased import stays erased when the journal is replayed.

Recovery now fills gaps and keeps existing records. A full check uses a separate copy of the journal in memory and refuses an incomplete recovery. If the server cannot put a damaged file aside, it leaves it in place.

The separate limit on automatic replay of large files is unchanged. The tests use disposable databases.
