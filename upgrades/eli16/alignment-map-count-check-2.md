# ELI16 — four more totals in the comparison table are now counted

## The problem in plain words

The check added just before this one counts four of the totals typed at the top of the table that compares Instar's two rule books. Four more typed totals were still unchecked: how many older rules have no newer counterpart beyond the listed ones, the breakdown of the differing rows by kind, how many newer rules have no older counterpart, and how many purpose rules are new or only partly covered. Someone could change any of them to a wrong number and nothing would notice.

## The fix

The same check now counts those four as well and fails with a plain message naming the wrong figure and the right one.

## What is not done

The lists of article numbers written beside some totals, and whether each row's own label is right, are still kept by hand. (An earlier draft said the purpose-rule total disagreed with its table. That was a miscount by the author; the total is right and is now counted.)

## What you will notice

Nothing, unless one of those totals goes stale. Then the change that made it stale is stopped until the total is fixed.
