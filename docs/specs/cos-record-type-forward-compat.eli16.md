# Older machines stop freezing when the Chief of Staff learns a new kind of note

## What this is

The Chief of Staff keeps its history as a stream of small records, and every machine an agent runs on keeps a copy of every other machine's stream. Each record has a type, such as a project binding, a check, or a daily note. When a machine receives a record, it checks it before saving it.

Until now, a machine rejected any record whose type it did not recognise. That sounds safe, but rejecting one record makes the machine mark the whole stream from that sender as suspect and stop at that record. Every later pull starts again at the same record, so the machine never gets past it. One new type of record would therefore freeze all Chief of Staff copying from that machine to every machine running an older version: no new bindings, no owner pauses, no checks. A rollback would cause the same freeze, because the rolled-back machine would still receive the newer records.

## What already exists

The same problem was already solved for one field inside these records: an unknown "event" name is stored and ignored rather than rejected. Every part of the Chief of Staff that reads these records already picks records by their exact type, so an unknown type is simply never read.

## What is new

An unknown record type is now stored and ignored too, as long as its name is short and well-formed (lower-case words joined by hyphens, at most 64 characters). The older machine keeps the incoming record on disk as it arrived, but every part of the Chief of Staff reads it as a bare type name with no other fields, and ignores it. A record whose type is badly formed is still rejected, exactly as before, and every known record type is checked exactly as before.

## The safeguards in plain terms

- Nothing that reads Chief of Staff records can act on an unknown record, because every reader asks for specific types by name.
- Readers see only the type name, so an unknown record cannot feed data into an older machine's decisions.
- An unknown type must keep to its own corner of the record keys, and a known record or a deletion found in such a corner is refused as malformed. So an unknown record can never take the place of a real binding, pause or check.
- Malformed type names are still refused, so this cannot be used to slip arbitrary text in.

## What a reader needs to decide

Nothing. This removes a freeze that could otherwise happen during any update that adds a new kind of Chief of Staff record. It should ship before any such new record type does.
