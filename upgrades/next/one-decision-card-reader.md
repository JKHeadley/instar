<!-- bump: patch -->
## What Changed
The Work Board can now read a "decision" on a card's open question: the exact act the owner is being asked to approve, its proof level, and when the ask expires. This is the first of two releases for one shared decision card. This release only reads the field; nothing writes it yet. Writing starts in the next release, once every machine in the pool runs this one.

When a card's open question carries a decision, three things change on this machine. The card's approval fingerprint (its material hash) includes the decision, so an approval given for an older version of the act no longer counts. A card without a decision keeps exactly the fingerprint it has today, so no existing approval changes. An answer must be exactly one of the options shown, and an answer after the ask has expired is refused. The console PIN cannot answer or approve such a card, on the single-card tap route or on the two bulk approve routes, because the agent can read the PIN; only the owner's Face ID tap in the Instar app settles it.

The change ships first because a machine without it silently drops the field it does not know. Such a machine would compute a different fingerprint from its newer peers, and its PIN route would let the agent record the owner's decision itself.

## What to Tell Your User
Nothing changes for you today. This update prepares your machines for decision cards that only your own Face ID tap can settle. A later update starts using them.

## Summary of New Capabilities
No new capability yet. The Work Board reads the decision field on a card's question, binds it into the card's approval fingerprint, accepts only an answer that is one of the shown options and only before the ask expires, and refuses the console PIN for such a card.

## Evidence
Code reading of the Work Board store: its record reader keeps only the fields it knows and drops the rest, so a machine without this release would drop the decision field, hash the card without it, and not know the card is phone-only. New unit tests cover the reader (a valid decision kept whole, each kind of invalid decision rejecting the record), the fingerprint (unchanged without a decision, different with one, unchanged when the question is answered) and the tap (a non-option and a late answer refused). New integration tests drive the single-card PIN tap route and both bulk approve routes against a decision card, each refused, and show the phone's tap still records an option. Tests are named for the test line; they were not run on the machine that drafted the patch.
