# Live tail sends one pass at a time — plain-English overview

## What this is about

When Echo runs on several machines, one machine holds the lead (the "lease") and the others stand by, ready to take over. So that a takeover can pick up each conversation where it left off, the lead machine keeps copying the latest lines of every Telegram conversation to every standby machine. That copier is called the live tail. Every five seconds it walks through the conversations and sends each one's new lines to each standby, one signed request per conversation.

## What went wrong

The copier ran on a timer that fired every five seconds no matter what. If a pass took longer than five seconds, because the lead machine was very busy (the Studio was at 99% CPU) or a standby answered slowly, the next pass started anyway, on top of the first. Two passes were then sending to the same standby at the same time. Each request carries an increasing number, and the standby refuses any number lower than the last one it saw, to stop replayed requests. With two passes interleaved, numbers arrived out of order, and the standby refused them. Each refused conversation then waited a little and tried again, which made more traffic, which caused more refusals. On 29 November, Mama PC refused 259 of the Studio's requests in 25 seconds this way.

## What changes

The copier now runs one pass at a time. If the timer fires while a pass is still running, that tick is simply skipped, and the next one picks up whatever changed. A planned handoff, which needs a final full copy, is never skipped: it waits for the running pass to finish and then does its own. Nothing about what is copied, or how, changes.

## Safeguards

A pass that fails clears the guard, so copying never gets stuck. Skipped ticks are counted and logged now and then, so a copier that is always too slow is visible. The change touches one file and is undone completely by reverting it.

## What a reader needs to decide

Nothing. This is a small reliability fix. The related, wider fix for out-of-order requests from other senders (one retry after a signed refusal) ships separately as the anti-replay change on 30 November.
