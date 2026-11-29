# Test machines that fix themselves (plain-language overview)

## What this is

Our pull requests are tested on several Macs: the Studio is the lead, and the M5, the Laptop and the Mini help. A helper's results only count if it runs exactly the same testing code as the Studio. Each machine has a fingerprint of that code, and when two fingerprints differ the Studio stops giving that helper work.

On Saturday 28 November the M5 sat out for about 13 hours. Its version had moved ahead of the Studio's, and someone switched its helper off while the versions were sorted out. The versions matched again in the evening, but nothing switched the helper back on until a person did it by hand. Justin called that unacceptable: a machine should not drop out of use for something that is easy to fix.

## What changes

1. **A held-out machine repairs itself.** A small steward runs on every test machine, whether or not its helper is switched on. It compares the machine's own fingerprint with the one the Studio broadcasts. If the instar version differs, it waits until no tests are running, installs exactly the Studio's version (going back a version if it is ahead), restarts its server and checks again. When the fingerprints match, the Studio takes it back automatically. If the difference is the Node runtime, or the settings, or the files themselves, the steward does not guess: it raises the alarm instead.
2. **Our own switch-offs get undone.** When the system switches a helper off on purpose, it now writes down why, signs the note, and records what would let the helper come back. When that condition holds and nobody has changed the setting since, the helper switches itself back on. If the note says "manual", or there is no note at all, it stays off and an alarm explains why. A switched-off machine also stays visible: it reports itself as "off, because..." instead of disappearing.
3. **Nobody is left out silently.** If any test machine is out of the line for more than 30 minutes, for any reason, one message goes to the configured alarm recipient (for Echo, the Chief of Staff) listing each reason separately ("out for memory", "waiting for a maintenance hold", "version repair waiting for a test to finish") and what is being done. Reminders follow at 2 hours, 6 hours, then daily while it stays out, and a note when it is back. If a repair fails twice, one message says so; the steward then keeps trying on a slow schedule rather than giving up. A machine that keeps dropping in and out is flagged as flapping and left alone until someone acknowledges it. Justin is told only if the Chief of Staff decides.

## What it will not do

- It never cancels a running test.
- It never lifts a hold marked "manual", or one nobody wrote a note for. Only a hold whose author declared the condition that ends it ("until the versions match", "until 7 a.m.") lifts itself; that is how a maintenance hold like the M5's gets undone, while a person's "leave this off" stays off.
- It never touches the Node runtime in this first version: instar cannot verify the Mac app's checksum, so a Node difference is reported, not fixed.
- It never installs anything other than the Studio's exact running version, and never a version below the owner's minimum build.

## Two more rules

- The daily 6:40 a.m. update job, which is how machines got ahead of the Studio in the first place, now updates only the Studio. Each helper then catches up to the Studio's exact version by itself.
- Switching a helper off through a plain settings change now leaves a "manual" note behind automatically, so it shows up in the alarm with who did it instead of vanishing. To let a hold undo itself, the one switching it off states the condition that ends it.

## Why the details matter

Two lessons from the M5 are built in. First, compare fingerprints only as each machine's running server reports them: a check run by hand with a different Node made the M5 look broken when it was not. Second, the real blocker was a switch nobody turned back on, so every automatic switch-off now has to record how it gets undone.

## Rollout

One setting turns it all off. It goes live on our own machines first: the Laptop will be deliberately put one version off the Studio to prove it fixes itself. Other agents get it only after a clean week.
