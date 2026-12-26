# The practice check no longer suggests refusing a machine that saves its own running session

## What Changed

In practice mode, the write check no longer notes or counts that it would refuse a session save which the existing guard allows. All other notes stay. The specification, its overview and the route page say so, and the constant that keeps the real mode shut carries a warning.

## What to Tell Your User

Nothing to do. Your agent saves its sessions exactly as before.

## Summary of New Capabilities

None. This is a correction.

## Evidence

Read on 26 December 2026: in practice mode this check always hands the decision to the older guard, so its suggestion never stopped a save. New cases with invented records: an owner that is out of date and an owner record that cannot be read, each without a note and with no counter raised, while the verdict itself stays; a save through the real state manager with the check before it; and a full start with an owner record on disk, where the save goes through, the other kind of note is still written and the status page answers. These four fail without the change. Further cases hold what must stay: a machine on standby refuses the save, a session survives a refused age check, removing a session record is still noted, and the shared graph keeps its own verdict.
