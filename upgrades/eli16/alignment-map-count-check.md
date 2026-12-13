# ELI16 — a check that recounts the comparison table's totals

## The problem in plain words

Instar keeps a table comparing its older rule book with its newer one. At the top the table states its own totals: how many rules it covers and how many match, differ, or exist only in the older book. Those totals were typed by hand, and they had gone wrong: the top said three where the table below it held four, and 100 where the rule book held 111. Nobody noticed, because nothing counted.

## The fix

A small check now counts the table's rows and the rule book's rules and compares them with the totals written at the top. If they differ, the check fails and says exactly which total is wrong and what it should be. It runs with the other checks every time someone changes the code or the documents.

## What is not done

It checks four of the totals, the ones that had drifted. A few other hand-typed figures in the same table are not checked yet, and the check's own description lists them. It does not judge whether any line of the table is right; it only counts.

## What you will notice

Nothing, unless someone adds a rule to the older book and forgets the table. Then their change is stopped with a plain message until the table is updated.
