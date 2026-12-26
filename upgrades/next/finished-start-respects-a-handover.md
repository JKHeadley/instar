# A signed local message no longer overwrites a newer handover when its session starts late

## What Changed

When a signed message from another local agent starts a new session, finishing that start no longer overwrites a handover to a different identified agent that happened in the meantime.

## What to Tell Your User

When a signed message from another local agent starts a new session, finishing that start no longer overwrites a handover to a different identified agent that happened in the meantime.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 25 December 2026, with the real conversation record and made-up agents: without the comparison the finished start replaced the newer peer and session, both where a signer was kept and where none ever was. With it, peer, session and signer of the newer record survive. Seven new cases. Three send signed messages with made-up keys through the real route: a kept conversation handed over during the start, one that never had a signer, and, as a control, the own key learned during the start. Four work on the record on disk: four starting states, two signers with the same name, five ordinary starts that must be saved as before, and an expired record. Six of the seven fail without the change. The two route cases among them show the fault itself; the four on the record fail there because the comparison they call does not exist yet.
