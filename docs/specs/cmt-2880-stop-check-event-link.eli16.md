# Stop-check records keep their stop-event id — Plain-English Overview

> The one-line version: each stop-check shadow record now privately remembers which stop event it was about, so later reviews can match a record to exactly one event.

## The problem in one breath

When an agent tries to end its session, a check called the stop gate decides whether the stop is fine. A smaller, cheaper model called Jev answers the same question alongside it, in shadow, and every one of those shadow answers is written to a record log so it can be graded later. To grade a record, a reviewer has to find the stop event it was about. The id that links the two was being thrown away on every record, so none of the existing records can be matched to their events.

## What already exists

- **The stop gate.** It decides every stop and writes one event per stop to a small database on the machine, under a random id.
- **The Jev shadow.** After the stop gate has decided, it asks Jev the same question and records both answers. It never changes the decision.
- **The record log.** It keeps one line per decision. Each line has a private part kept only on this machine and a cleaned part that can be served and shared with the agent's other machines.
- **An existing link field.** It was built for a different kind of id: ids minted by the model router, which always start with `d-` or `b-`. The writer drops anything else, by design.

## What this adds

The stop-event id now has its own field, written only into the private part of stop-check records. The writer checks that it is exactly the kind of random id the stop gate creates, and nothing else. Every other place in the record that claims to hold such an id is cleaned out first, so the one stored id is the real one.

- The cleaned, shareable part of the record never contains the id, including after a rollback to the old code.
- Records from any other decision keep exactly their old behaviour.

## The new pieces

- **A careful copier for stop-check records.** Before saving, it copies the record's context using only plain stored values. It never runs code hidden in the data (getters, custom serializers, proxies), and it has firm limits on depth, size and work. Anything it cannot copy safely is saved as a fixed "unserializable" marker, and the missing id is counted.
- **A shape check in the stop check itself.** Before handing the record to the writer, the stop check confirms the context has only its own fixed fields, including Jev's real answer formats. That keeps the copier's one unavoidable step small. A failure is counted and saved with the marker; it never crashes and never changes the decision.

## The safeguards

**Prevents a fake id from being trusted.** Only the stop check's own value can fill the private slot. A value someone places in the data, at any depth, is removed and counted, without the value being logged.

**Prevents the id from leaking.** The id lives only in the machine-local part that every reader already strips. Tests confirm it is absent from the local read, from what other machines receive, and from shortened records' previews.

**Prevents a slow or hostile record from doing harm.** Every limit is checked before anything is serialized, and prototype tricks cannot reach the saved record. Those tricks are tested in a separate process so they cannot disturb other tests.

## What ships when

One small pull request: the writer, the stop check, the shape check and the tests together. Existing records stay unmatched; only new records carry the id.

## What you actually need to decide

Nothing new: this repairs a link that was meant to work and was approved as a narrow, record-only fix, with the stop check still in shadow and its live switch untouched.
