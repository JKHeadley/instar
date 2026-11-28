When Justin tapped Promote to turn on the feedback fixer, the system recorded his approval. The status page then said two contradictory things about it: that the approval was live, and that it had been withdrawn.

The approval really was live, and the fixer could see that. The part that decides whether the fixer may work reads the approval record directly, and it was always right. Only the status page was wrong. It checked whether the "withdrawn at" field was empty by testing for one kind of empty value, but a record that has never been withdrawn holds a different kind of empty value. So every live approval looked withdrawn to the page.

Now the page treats either kind of empty as "never withdrawn". A live approval shows as live and not withdrawn, and an approval that really was withdrawn still shows as withdrawn. Two new tests check both cases, so the page and the system agree again.
