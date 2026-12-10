# Side-Effects Review: the Work Board reads a decision on a card's question (release A)

**Version / slug:** `one-decision-card-reader`
**Date:** `2026-12-08`
**Author:** `Echo`

## Summary of the change

One optional field, `decision` (`{ kind, action: { target, params, version }, level, expiresAt }`), is read on a Work Board `waiting-on` record, carried by the fold on the question and on the card, and bound into the card's material hash only when present. `tap()` refuses an answer to a decision question that is not exactly one of its options (`not-an-option`) or that comes at or after `expiresAt` (`expired`). The console PIN tap route and the two bulk PIN approve routes refuse a card whose open question carries a decision (`phone-only-card`). Nothing writes the field in this release.

## What can break

- **Nothing on existing cards, by construction.** No record carries `decision` today and no route or service writes it, so every existing card folds, hashes and taps exactly as before. The hash adds the field only when present.
- **A record with a malformed decision becomes unreadable on this machine.** The decision's shape is exact; an unknown key inside it, or a bad value, rejects the whole `waiting-on` record (the card shows it under `unknown`). Only the release that writes the field can produce such a record, and it must ship its writer after this reader, with no new key inside `decision` unless a reader for that key ships first.
- **Adding a decision question to an approved card voids its approval and evidence.** That is the intended binding: the act changed. It matters only from release B on.
- **The PIN refusal copy says "tap Approve".** It is reused unchanged from the phone-only card refusal; on a decision question the owner chooses an option instead. Wording only.
- **Mixed pools.** A machine without this release drops the field. That is why writers wait until every pool machine runs this release.

## Rollback

Revert the change. With nothing writing `decision`, a revert loses no data and changes no card. If release B has already written decision records, roll back release B first; after that, a reverted machine drops the field again (the harm this release exists to stop), so release B must not be re-enabled until every machine runs this reader again.
