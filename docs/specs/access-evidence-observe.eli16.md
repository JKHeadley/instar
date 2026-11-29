# Access evidence, slice 1: the plain version

## What this is

Sometimes an agent asks a person or a support team to do a job the agent could have done itself. On 23 November an agent asked a vendor's support team to rename an app, when the rename was available to it in the vendor's portal. It also asked someone for a password before it checked the sign-ins and recovery routes it already had. Justin approved a design that fixes both. This change is the first step of the part the Subscription Management project owns.

## What already exists

The agent keeps a list of browser profiles, one per account. Each entry records which account the profile holds, where the account's secrets are kept (by name only), and when the sign-in was last checked. That list says "I am signed in here". It never says "I checked, and I can rename this app". It also lives on one machine only, so the agent's other machines cannot see it.

## What is new

1. **A small record of what the agent has proved it can do.** Each record names:
   - the account and the service;
   - the action, for example "rename app";
   - what the action applies to;
   - how it was proved: a check, a permission answer, or reading back a finished change;
   - when it was proved, and when it stops counting.

   A sign-in alone never counts as proof. The record holds no passwords, codes, screenshots or email contents, and it refuses anything that looks like a secret.
2. **The record is shared with the agent's other machines**, so a machine that is offline does not leave the others blind. A record from another machine is a hint. The machine that does the work checks again first.
3. **Two existing checkpoints show the record and take notes.** They are the check that runs before a tool changes something on an outside service, and the review that reads each outgoing message.
   - Each one shows the session any recorded proof for that service.
   - A separate small model check, with its own small daily budget, decides afterwards whether a message asked someone else to act. It adds no delay to sending.
   - Each one notes whether the ask had fresh proof behind it, stale proof, none, or could not be told.

   Nothing is blocked or held. In this first step the proof is the agent's own word, and it is labelled that way. Proving it by machine comes in the next step. Until then, the regular review checks a sample against what really happened.
4. **One summary page counts those notes**, so the regular model review can see how often agents ask for help they did not need. That count decides whether a later step should start holding such asks.
5. **Agents are told** to look up the record before asking for help, and to write one after they check or finish something.

## Safeguards

- Nothing can be stopped by this change. It only records.
- Secrets have no place in the record, and anything shaped like one is refused.
- Old proof expires: after 7 days for a check, and 30 days for a finished change. Expired, cancelled or conflicting proof never counts.
- Turning the two settings off brings back exactly today's behaviour.

## What comes later

- Recovering a missing password safely is the next slice, due for review on 4 December.
- Holding uncertain messages, and the live tests on Telegram and Slack, come only after the review has read real numbers from this slice.

## What you need to decide

Nothing. The design is already approved. This slice ships to development agents only and records notes without changing any decision.

What comes next (slice 2, the team audience, any enforcement, and the live Telegram and Slack proofs) is tracked as one dated follow-up, CMT-2065 on the Laptop: review by 4 December, merge by 7 December.
