# Six more features accept the addresses you trust for your machines: the plain-English version

## What this change is

Your machines talk to each other, and before one sends its secret pass to another it checks the address it is about to use. By default it accepts only local network addresses and a few well-known secure services. You can add your own trusted secure addresses in a setting, and most features already respect it.

Six features did not: job coverage across machines, copying jobs between machines, the attribution trace that asks your other machines where a rule came from, job triage across the pool, machine care across the pool, and remote desktop. If one of your machines could only be reached through an address you added yourself, these six refused it, even though the rest of the agent could reach it.

## What already exists

The address check itself, and the setting that lists your extra trusted addresses. Neither changes.

## What is new

The six features now hand your setting to the same check, exactly as the others do.

## The safeguards

- They still talk only to machines in your own machine list; the setting can widen which address is used, never which machine is contacted.
- With no extra addresses set, nothing changes.
- Tests show each of the six accepts a trusted address with the setting and still refuses it without, and that every place that builds them passes the setting.

## What needs deciding

Nothing from a person. The Chief of Staff asked for this as one small change.
