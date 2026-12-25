# A memory lookup shows only what it was asked for

## What Changed

In "Look up a memory’s sources" and in "Look up an entry by its id", a result now disappears as soon as you type another id; in the first, also when you choose another kind or audience. Press "Look up" to see what the new choice gives. A late answer to an older lookup is ignored.

## What to Tell Your User

A memory lookup no longer leaves your own result standing under another audience.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In Chrome on 25 December 2026, on the shipped page with made-up memories and answers given late, a wrong result stood on the page in all five tried cases: an older lookup last, with a result and with a failure; the audience changed after and before the answer; and another id typed. With the change it stood there in none. In "Look up an entry by its id" the first entry replaced the second when it was answered last; with the change the second stays. Twelve cases in a new file run the shipped page with its own controls. Eight are for the sources of a memory: an older lookup that ends last, with sources and with a failure; one that ends first; the audience changed and changed back during a lookup; the audience changed after it; another id and another kind; the taps from a source to its memories and back; and a failed lookup. Four are for an entry by its id: an older lookup that ends last, with an entry and with a failure; another id typed; and an ordinary lookup with a wrong id before it. Nine are planned to fail without the change; three are controls.
