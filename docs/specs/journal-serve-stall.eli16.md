# Journal serve early stop (car 5), in plain words

When another of Echo's machines asked for journal entries it had not seen yet, the server read every journal file from the beginning, even when the other machine was only a few entries behind, and could do nothing else meanwhile. Now it stops reading once it reaches what the other machine already has.

Nothing is deleted and undoing the commit restores the old behaviour.
