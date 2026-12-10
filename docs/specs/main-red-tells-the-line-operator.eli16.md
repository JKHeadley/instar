# A red main now messages the session that runs the line, in plain words

When Instar's own main branch breaks, the test line stops every merge until it is fixed. On 9 December it was broken for an hour and nobody knew: the only alert was a quiet item in a list of 2,268 that had been open since 20 November, so it looked like old news. Now the line sends one message to the session that runs it (a setting, `monitoring.localVerify.operatorSession`) when main goes red, naming the failing file, and one when it is green again. The old item now closes when main is green, so the next red shows up as new.

Nothing is deleted and undoing the commit restores the old behaviour.
