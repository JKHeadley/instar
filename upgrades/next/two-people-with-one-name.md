# Two people with the same name keep their own records

## What Changed

Only a matching channel and number can automatically find the existing contact. Outside code using `RelationshipManager.findOrCreateAsync` should call `findOrCreate` with the same arguments. It returns the record directly. Existing await expressions still work.

## What to Tell Your User

People with the same name keep separate records. If you know that two channels belong to the same person, you can link them. Existing records stay as they are.

## Summary of New Capabilities

None. This is a correction.

## Evidence

To be looked at after the installation: check a same-name lookup using invented records and verify the original channel links remain intact. The cases cover different numbers, different channels, an intentional link and a record that already contains more than one number.
