# Design Standards documents: Telegram source numbers removed (plain-English overview)

Some of our public design documents say where an idea or rule came from. Ten of them did this by writing down the exact Telegram message number and conversation number of the owner's original message: the design standard and the design-feedback cards DF-0001 and DF-0008 to DF-0015. Those numbers point into a private chat, so they should not sit in documents that anyone can read.

This change takes out only those numbers. Each of the ten lines still says that the source was a Telegram message, still gives the date, and now adds that the message and topic numbers are kept in the agent's private records. Everything else stays exactly as it was: who said it, the existing wording, the notes about how the message was checked, and the internal tracker references. The change does not rewrite history and does not touch any code.

The new text is written in round brackets rather than the square-bracket source-marker style, so the part of Instar that reads source markers will not mistake it for a broken marker. Nothing reads these lines at runtime, so behavior does not change. If this ever needs undoing, reverting the one commit restores the previous text. Other places the privacy sweep flagged as possible but unconfirmed are left alone for separate review.
