# A receipt that is only written when the parcel is on the shelf

The agent keeps every message in a small database, so it can remember conversations. For each message it writes, it notes: stored.

The database has a few rules. A message must have a text and a time, for example. If one of them is missing, the database does not keep the message. It also does not complain, because it was told to skip such rows quietly. The agent did not look. It noted "stored" anyway.

That is like a clerk who stamps the receipt before checking whether the parcel is on the shelf. Mostly the parcel is there. When it is not, nobody finds out.

Now the clerk looks first. The database says after every write how many rows it added. If it added none, the agent notes "not stored", counts it, and reports which message is missing.

We looked for real cases in one agent's memory, among more than 46,000 messages, and found every one in place. So this is a small safety repair, not the end of a big loss. Errors that are loud today stay loud.
