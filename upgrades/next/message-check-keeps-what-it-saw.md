# A check of an outgoing message can be repeated on the same computer

## What Changed

On development agents the decision log of the message check now also keeps the parts of the question that the check answered: the message, the last messages shown to it, and the other notes. Credentials are taken out before anything is stored. A copy that is too large, or that cannot be cleaned, is not kept, and the decision itself still is. The log stays on the computer. Both ways of backing up an agent folder with Git now refuse to carry it, even if it stood in an earlier state of the folder.

## What to Tell Your User

On most agents nothing changes. On a development agent, wrong decisions about outgoing messages can now be looked at again on the same computer. These copies can include words of other people from the conversation, and they can stay for up to 14 days after a message was deleted. You can switch this off.

## Summary of New Capabilities

On a development agent the existing decision log keeps the parts of the question that the message check answered. A small program counts how many of them can be rebuilt exactly.

## Evidence

Seen on 25 December 2026: a message without its link was let through, and only its fingerprint was left. One kept copy may take up to 40,000 bytes; a larger one is not kept and is named as too large. Nine planned cases fail without the change and pass with it. A made-up mark is found only in the local log and in none of the views, exports and backups.
