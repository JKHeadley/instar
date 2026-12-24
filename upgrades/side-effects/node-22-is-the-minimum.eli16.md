# Saying goodbye to an old engine

Our program runs on an engine called Node. Every engine has a year in which its makers stop repairing it. For version 20 that was April 2026.

We still tested every change on version 20 as well as on version 22. In two weeks 24 of those tests stopped in the middle, without any message. All 24 were on version 20. On version 22 it did not happen once.

We could spend days looking for the reason inside an engine that nobody repairs any more. Instead we ask a simpler question: do we still need it? Our own machines run on version 24. Among the agents that send us reports, none has used version 20 since the autumn.

So the tests move to versions 22 and 24, and a new agent needs version 22.13 or newer. If somebody has an older one, the installer says so and explains what to do, as it already did for even older versions.

An agent that runs on version 20 today is not switched off. It keeps running and keeps getting updates. But we no longer test on that version, so its owner should move to 22 or newer.
