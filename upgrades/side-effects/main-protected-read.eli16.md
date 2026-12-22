# When a passing check loses its connection

A computer can finish checking the main branch just as the connection drops. It knows which version passed but cannot tell whether another change arrived. Previously it could lose the chance to use that result and start a second full check.

The verifier now keeps the result in memory for one more look at the branch. Suppose a change landed during the check and a release followed it. The verifier must still prove which change landed, what the release changed and whether the tested code matches. If any required proof is missing, the full check stays in place.

If a temporary network error interrupts a separate lookup of a landing, the verifier can try that lookup again while it still owns the work. The other adjustment keeps a test of the process scanner from depending on how fast a busy machine answers.
