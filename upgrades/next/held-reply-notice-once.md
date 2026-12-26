# A notice about an undelivered reply is recorded once

## What Changed

The server looks regularly at replies whose delivery failed or could not be confirmed, and keeps one notice for each. It raised the same notice again at every look for seven days. Each time it wrote the whole notice list again, the notice counted as new for the automatic clean-up, and a notice that somebody had closed was opened again. Now a notice is written when the reply is first found and again only when its state changes. Notices of a running conversation and the closing after a confirmed delivery work as before.

## What to Tell Your User

If a reply of mine may not have arrived, you find one notice about it. When you close it, it stays closed unless something new happens with that reply.

## Summary of New Capabilities

None. An existing notice is repeated less often.

## Evidence

Observed on one server: about 125 open notices, raised about 18,400 times together, up to 212 times each, over seven days each. The list written each time was 1.8 MB. Test: three looks at the same unconfirmed reply give one record; another state, or other words, gives a new one; a notice closed by hand stays closed until the state changes.
