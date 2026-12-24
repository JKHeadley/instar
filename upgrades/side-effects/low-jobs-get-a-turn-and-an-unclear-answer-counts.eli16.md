# Low-priority jobs get a turn, and an unclear answer counts

**Change class:** correction — corrects: observed: low-priority jobs that never started while usage was only estimated (three reports); and on 2026-12-24 one computer's log shows 34 answers of the stop check thrown away within four hours as faults, each with the rule "unclear" and the decision "allow" — surface: low-priority scheduled jobs run again on agents without a real usage reading, and the health page no longer reports a problem because of such an answer

These two changes share no file and are tested together. An agent runs jobs on a schedule and holds the less important ones back when much of its weekly allowance is used. Some agents can never read how much is really used. They only have an estimate, and it can be far off. Their less important jobs then never ran at all, and nobody was told. Now one of them may start every hour. If the 5-hour limit is known to be full, nothing starts, as before.

The other change concerns a small check that asks a language model whether a session was right to stop. The model often answered: this is unclear, so let it stop. The program took that for a contradiction, threw the answer away and noted a fault. Now this answer counts as unclear. Real contradictions are still thrown away.

There is nothing to set.

## Low-priority jobs get their turn

An agent runs jobs on a schedule. Each job has a priority. When the agent has used most of its weekly allowance, it holds the low-priority jobs back first, so that the important ones still run.

For that it needs to know how much has been used. Usually it asks the provider. When that is not possible, it counts what it finds in its own files and makes an estimate. The estimate can be far off: some agents saw "200 percent" for days, which cannot be true.

The rule for an estimate was careful: let medium and important work run, hold low-priority work back. That is sensible for an hour. But for an agent that can never read its real usage, the estimate is all it ever has. Its low-priority jobs then never ran at all, not once, and nobody was told.

Now one low-priority job may start every hour. Only a real start uses up that place; a part of the program that merely asks does not. A job that was held back is tried again after a minute, five minutes, a quarter of an hour, and so on up to two hours. The rest of the hour stays as careful as before. If the 5-hour limit is known to be full, nothing starts, as before.

An agent that can read its real usage notices no difference. If this turns out wrong, going back to the old version undoes it; nothing is stored.

## An unclear answer is an answer

When a session of an Instar agent stops working, a small check asks a language model: was it right to stop here? The model gives two things: a decision, which is "continue", "allow" or "unclear", and the rule on which the decision rests. Each rule belongs to one decision. If the two do not fit together, the program throws the answer away and notes a fault.

That is sensible, because a contradiction can mean that the answer is worthless. But one contradiction was no real one. The model often named the rule "this is unclear" and wrote "allow" as the decision. In its own words: I cannot tell, so let it stop. On one computer that happened 34 times within four hours. Each time the program noted a fault, and the health page reported a problem, although the check had worked and had given a usable answer.

Now this one pair counts as "unclear". All other contradictions remain faults, as before. For example, "unclear" together with "continue" is still thrown away.

Does this let a session stop that would have been kept going? No. After a fault the session stops, and after "unclear" it stops as well. The only decision that keeps a session going is "continue", and nothing changes there.

Does a person get a message because of such an answer? No. "Unclear" is only written to the log.

What changes is the record. Such an answer is now stored as "unclear" together with its rule, where before there was only a fault without a reason. From the day of the install the number of faults falls and the number of unclear answers rises by the same amount. That is the correction, and it does not mean that the model behaves differently. Such answers also no longer count towards the pause that the check takes after several faults in a row. So the check is awake more often, and in that time it can notice another session that stopped too early. That session is then kept going, or its owner hears of it, which is what the check is for.

There is no new setting. To undo the change, revert it.
