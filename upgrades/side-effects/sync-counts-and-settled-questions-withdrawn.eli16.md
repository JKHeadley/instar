# Sync skips are counted, and settled questions can be withdrawn

**Change class:** correction — corrects: observed: on 2026-12-24 a review grouped 51 open reports of files that stay on one machine on purpose but were recorded as faults; and on the same day the owner's Needs You list still held a question of 2026-12-07 whose own note says nothing is needed, and the server refused its withdrawal — surface: sync logging and the health report, and the Needs You list

These two changes share no file and are tested together. Some files belong to one computer only, for example notes about a program that runs there. The rules keep them there, and that worked. But each time, the health page got a new fault for each such file, and a real fault could be buried among them. Now one line in the log says how many files stayed. Which files stay is not changed, and a real sync failure is still reported.

The other change concerns the list of things that need the owner. The agent sometimes puts a question there, and the question settles itself before the owner answers. The agent could already take back a card it had opened, but not a plain question. Now it can, as long as no person has touched the card. The card and the reason stay in the history, one call puts it back, and anything the owner does on it afterwards wins.

## Files kept local on purpose are counted, not reported as faults

Some files describe work an agent needs on every machine. Others describe just one machine. A local session file, for instance, can point to a process running only on the computer where the session started. The existing sync rules keep those files where they belong.

The problem was what happened after the rules worked. Each time Git Sync saw one of those files, it wrote a new entry to the health report as if something had gone wrong. On a busy machine, seeing the same files again and again could bury a real fault under hundreds of routine entries.

With this change, a batch that skips files writes one line to the server log saying how many files stayed local. A path that appears twice counts once. The line leaves out file names. A batch with no such files adds no line. The health page can still show older entries until they expire. No one has to edit the sync rules or move a file.

A real problem such as a failed attempt to get Git back onto a branch can still produce a warning. The change affects the way a deliberate decision is reported. It leaves the decision itself alone.

## A settled question can leave the Needs You list

The agent sometimes puts a question on the owner's Needs You list. Sometimes the question settles itself before the owner answers. On 7 December the agent asked who should decide things while the Chief of Staff conversation was offline. Nineteen minutes later that conversation was back, and the agent wrote on the card that nothing was needed any more. The card still stood on the list on 24 December.

The agent already had a way to take back a card it had opened, as long as no person had touched it. But that way only worked for cards about something that goes out, such as a message or a payment. A plain question was refused.

Now a plain question can be taken back too, if it waits on a person. The card is not deleted. It keeps its history and the reason, and the agent can put it back with one call. If the owner has done anything on the card, the agent cannot take it back. If the owner acts on it afterwards, the owner's action wins.

What stays refused: the agent's own work cards, cards the server makes itself, app version cards that are approved on the phone, and every card a person opened or asked for.
