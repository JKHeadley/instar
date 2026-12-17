# The slow recovery tests now say where their setup time goes (plain-English overview)

**Change class:** correction — corrects: observed: in Local Verify runs 933deec0 and e3144a79 (16 Dec 2026), the four recovery-installation integration files took the top four integration timings, and most of their setup time lay outside the measured slot work, with no field to say where — surface: test timing metadata in four integration tests and their shared helper

Four tests that install the recovery service in a scratch folder are the slowest integration tests. Their reports already showed how long setup and the test itself took, but not where the setup time went.

Now each test also records four parts:
- copying the installed program;
- copying the update programs, which only some tests do;
- the enrollment's preparation;
- deleting the scratch folder afterwards.

This only measures. Nothing the tests check or do has changed.

## Seen before

- **Searched:** what these tests already measured.
- **Found:** (searched 2026-12-16) setup, test and program-preparation times, but no split of the rest of setup and no cleanup time.
- **Differs:** the four parts are now timed.
