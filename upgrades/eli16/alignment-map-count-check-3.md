# ELI16 — a broken table row now gets a plain message

## The problem in plain words

One check counts the totals typed at the top of the table that compares Instar's two rule books. If someone left one row of the purpose-rule table half-typed, the check did not say so. It crashed with a wall of technical text, and the person had to work out which row was wrong.

## The fix

The check now says which line of the table has no status and carries on, so the message names the row to fix.

## What is not done

Nothing else changes. The check still stops a change that leaves the totals wrong.

## What you will notice

Nothing, unless a row of that table is left unfinished. Then the message names the line.
