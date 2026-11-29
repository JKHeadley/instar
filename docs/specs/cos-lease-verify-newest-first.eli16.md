# The lease check stops re-reading its whole history: the plain-English version

## What this change is

The Chief of Staff runs only while its owner has recently confirmed it (a "lease"). Each confirmation is saved as a signed record, and the records pile up over time. To answer "is the lease still valid?", the server looked at every record it had ever saved: for each one it read a key file from disk and checked the signature. All of that happened on the server's single main thread, so nothing else could happen while it ran.

That question is asked often, including every time a session starts (the session's startup asks the server what it can do, and part of that answer is the Chief of Staff's status). On the Mac Studio it took about a second, and the server could not answer anything else in that second. It is one of the reasons the Studio froze when sessions started.

## What already exists

The rule for the lease stays exactly the same: the newest confirmation whose signature checks out decides when the lease expires.

## What is new

The server now looks at the confirmations from newest to oldest and stops as soon as it finds one whose signature checks out. Because the newest valid one is the answer anyway, the result is identical, but it usually takes one check instead of hundreds. The key used to check signatures is also kept in memory for 30 seconds instead of being read from disk every time.

## The safeguards

- Same answer in every case; tests compare it with the old full check for every order of records.
- A forged or broken newer record is still rejected and counted.
- A changed key is picked up within 30 seconds.

## What needs deciding

Nothing from a person. The Chief of Staff asked for this fix today.
