# After a restart a machine steps back when another one already leads

## What Changed

If your agent runs on several machines and one of them restarts while another has taken over, the restarted one now steps back as soon as it learns of it, at whatever step of coming back that is, and stays back until it is its turn again.

## What to Tell Your User

After a restart, only one of your agent's machines answers you.

## Summary of New Capabilities

None. This is a correction.

## Evidence

In the coming exercise two machines come together again after a cut: one leader must remain within seconds, and one test message must be answered exactly once. The real lead rules, the real store on disk and real signatures are used; only the network and the clock are stand-ins. Another leader appears at four different moments: at the first question, before the announcement, during it, and before a late confirmation. In each case the restarted machine steps back and stays back over three more tries. A third machine repeats the old lead in all cases, which must not mislead it. When the other lead has ended, the machine leads again with a new number. The existing cases, among them a newer lead, stay green.
