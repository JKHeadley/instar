# Reports stay on the machine until the owner agrees

## What Changed

Before each attempt to send a fault or feedback report, the agent now reads the owner's decision. Without a yes the report stays on the machine. With a yes a short fixed summary goes out: the kind of report, one name from a fixed list of parts of the program, the version and a number for the report. The greeting of the setup says the same.

## What to Tell Your User

Reports about faults and ideas stay on your machine until you allow me to send them. If you allow it, a short fixed summary goes out, never your words or mine. I cannot ask you for that permission yet; the question comes with a later update, and until then I send nothing. Only reports made after your permission can be sent.

## Summary of New Capabilities

None. This is a correction.

## Evidence

On 26 December 2026 the greeting of the setup and the sending of reports did not say the same about when a report may leave the machine. Without the change nine new or changed cases in five test files fail, as planned. With it 203 unit, one integration and 51 end-to-end cases pass, and the tests around the server pass on the same program text. Not covered: the question to the owner, which is a change of its own.
