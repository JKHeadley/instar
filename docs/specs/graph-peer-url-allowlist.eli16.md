# Conversations Sync: Use the Allowed Secure Route — Plain-English Overview

> The one-line version: the part of the agent that keeps conversations in sync across machines could not use the one secure route the Studio has to the MacBook, and wrongly treated "I refused my own route" as "the other machine misbehaved". Both are fixed here. Restoring the sync group itself is a separate choice, made today.

## The problem in one breath

The machines keep a shared conversation list in sync. To do that they ask each other for signed records and send each other updates. For safety, they only make those requests over routes they trust: encrypted web addresses on approved domains, or the home network. The MacBook's only usable route from the Studio is an encrypted address on our private Tailscale network, and that domain is not on the built-in list. The operator can add domains to a list for exactly this, and most machine-to-machine requests already honour that list. The conversation sync did not, neither when reading records nor when sending updates.

## What changes

**Part one.** The conversation sync reads the same list for both kinds of request. On the Studio, this adds secure addresses on our own private Tailscale network to the places conversation sync already trusts. It is never Tailscale's whole domain. I set it only on the Studio, the one machine that needs it, because other features on a machine read the same list. It takes a restart there, and I note the old value first so it can be put back.

**Part two: a blocked route means "can't reach", not "suspicious".** When the sync refused one of its own routes, it never sent anything, but it still wrote down that the other machine had answered in a way it could not check. That note blocks the sync until the other machine is checked properly, and a machine you never reach can never be checked, so the sync stayed stuck. Now a route the machine itself refuses counts as "can't reach right now", the same as a machine that is switched off. A real bad answer from the other machine still blocks, exactly as before. Being unreachable still is not a free pass: some kinds of writes still wait until each machine has been seen at least once, and the recovery step that declares a machine lost still refuses while our own setting blocks any machine, so a machine our own setting hides is not declared lost by mistake. (A machine that simply does not answer can still be declared lost, with the owner's approval, as today.) The recovery step checks this fresh each time it runs, so the refusal ends by itself once the machine is reached.

**What this does not fix yet.** The review also found that the MacBook's sync group has only two members, the MacBook and the retired old Studio, and that the old Studio was retired by hand rather than through the recovery steps. So getting sync running again across all the machines is a separate choice: recover this group, or start a fresh one from the current machines. The Chief of Staff has chosen a fresh group with all five machines, plus a small tool that re-creates the 21 conversation groups Justin made by hand, so he never has to rebuild them. Parts one and two are needed for that, and come first.

## The safeguards

- Unencrypted requests over Tailscale stay refused, as the security rule says.
- Only encrypted (https) addresses can use the list, and the sync only ever talks to machines in our own machine list. Every device on our own private Tailscale network is trusted to receive the sync's access token. That is the same trust our existing tunnel domain already has, and only the owner's Tailscale account can add devices to that network.
- A real refusal from a live machine still blocks, exactly as the existing test requires.
- Every change can be undone: remove the list and restart, or revert the change. Existing notes are left as they are.

## What happens after it is live

The Studio can reach the MacBook over the allowed route, and a route a machine refuses itself no longer leaves a note that blocks forever. Sync across all the machines resumes once the recovery choice is made and carried out.
