# Verified project progress side effects

The Chief of Staff loop adds a time-limited read in the background. It reads the existing project registry, checks exact linked pull requests, accepts matching records from Local Verify, and reuses the existing deterministic checklist evaluator. It does not run another test suite or model evaluation. The existing Chief of Staff action cadence and restart logic remain separate from the display fields.

The observation is held in memory and displayed with its timestamp. A leader change or restart temporarily loses that observation until the elected reader samples the same source records. Progress is never computed from a repository-wide merge count, an unverified session note, or a transient diff. Incomplete source reads leave stall detection unknown. An older verified event for the same binding can remain visible during a failed refresh.

The refresh shares exact repeated lookups and rotates which projects are observed first within a fixed background read window. Genuine slow or unavailable sources can leave some rows incomplete. The coverage view reads the existing registry and binding list without adding a membership writer. Registry-only rows cannot start work or claim a verified stall.

Independent review concurred after the sampler was limited to the complete non-flushing journal, explicit conflicting pull request references were rejected, and both the outer reading window and its network subcalls were bounded. The review also verified that old checklist results cannot establish a current stall and that sampling order rotates.

The HTTP and lifecycle checks verify the status fields on the normal read path. The HTTP fixture uses a real journal and controlled external results. It does not establish that the preview is deployed to Echo.

## Rebase verification follow-up

The rebase moved the existing roster read block next to the new progress sample. That changed which lines the fallback scanner inspected together and raised the count from 493 to 494. The block now sits in its original position from main. Its methods, initialization and unavailable-roster behavior are identical. There are no new state fields, reads, writes, or rollout effects. Reverting the move restores the scanner failure without changing runtime behavior.

An independent reviewer concurred on staged tree `20f63fb0` after comparing the block byte-for-byte. Type-checking and 74 tests passed across the fallback ratchet, Chief of Staff loop and progress unit tests, and Chief of Staff check-in integration tests.
