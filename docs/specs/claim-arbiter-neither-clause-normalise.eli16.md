# Claim arbiter: a bad detail on an unused clause no longer wastes the verdict (plain-language overview)

When an agent replies, Instar can check whether the reply claims something was done ("I deployed it") without the session actually doing it. To do this, it splits the reply into clauses and asks a model to label each one: a promise for the future, a claim that something is done or happening, or neither. For each clause the model also fills in a few details: what kind of action it is, when it happened, and whether the session's own tool use backs it up.

The check is careful. If the model's answer is malformed in any way, it throws the whole answer away for that reply and counts the reply as a failure. The check also watches its own failure rate: it is not allowed to act on its verdicts until seven full days in a row each have fewer than 5 failures in 100 replies.

On this agent, the check failed on 8 to 15 replies in every 100, every day for the last week. So it could never start acting. Most failures came from two details: the action kind and the "backed up" yes/no. The failure records deliberately do not keep the model's text, so we cannot see the exact bad values.

What this change does: when the model labels a clause "neither", none of that clause's details are ever used. A clause the model leaves out entirely already gets the plain defaults (kind "other", time "none", backed up "no"). Now a "neither" clause with a malformed detail gets those same defaults, instead of spoiling the answer for the whole reply. A clause that promises or claims an action is still checked exactly as strictly as before, so nothing that matters is loosened.

What it does not do: it does not change the question asked of the model, and it does not lower the 5-in-100 bar. It also does not touch the other kind of failure, where the model provider itself errors. If most malformed details turn out to sit on clauses that do matter, the failure rate falls less, and the check simply stays in observe-only mode as it is today. Undoing it is a single revert.
