## ELI16 — Make the job launch test's fake version command respond immediately

The job launch lifecycle test starts a server and launches a fake Claude executable. The server asks that executable for its version and writes the answer to job history. The fixture used to start a subshell and a sleep process before answering. That extra work reduced the time left to answer when the verifier was busy. The fixture now uses two shell builtins and answers immediately from the separate directory that the version probe is supposed to use.

## UX Impact

**Audience:** Maintainers running and reviewing verification. The lifecycle test no longer adds an artificial delay to the version response. Production job launch behavior and the version probe deadline stay the same.

## Verification

Requested as rank-1 main-line repair. The fixture was checked from both the project and neutral directories.

## Second-pass review

**Reviewer:** Pipeline Strategy (independent)
Concurred on the exact implementation tree 6fc8ff3080c9988bf242e33aa606188c1d7b0fc0 in handoff 252234b3-40e2-44c2-87a6-f83215e55cc5. Direct fixture checks verified rejection from the project, its subdirectory and a symlink, and success from a similarly named sibling and the neutral directory.
