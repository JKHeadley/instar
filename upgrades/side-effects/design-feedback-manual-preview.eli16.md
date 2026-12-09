# Checking the feedback records by hand (plain-English overview)

## What is wrong today

The two previous changes built readers that check the feedback records behind the design rules, but nobody can run them: they exist only inside the code and its tests.

## What already exists

There is already a manual design inspection command that an agent or developer runs on purpose to look at the committed design rules. It never runs by itself and cannot approve anything.

## What changes

That manual command gets an optional feedback switch. With it, the inspection also reads the committed feedback records and reports broken links between records and rules, changelog rows that name the wrong rules, and records that were deleted. It refuses to follow linked files, so a record cannot point the check at something outside the repository.

## Safeguards

- It runs only when someone asks for it; nothing starts it automatically.
- It reports findings only. It cannot block or approve a design or a merge.
- It does not check who sent the feedback; that stays with the owner's request card.
- It can be removed on its own with nothing stored to clean up.

## What you need to decide

Nothing. This is one approved part of the design check project, tracked as CMT-158.
