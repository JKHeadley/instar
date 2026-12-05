# Codex private conversations

## What Changed

Codex member conversations gain a dedicated private runtime. Readiness checks the effective engine and real confinement rather than accepting a Claude version number. The serving process verifies its private policy and tool catalog, receives no broader Instar credential, and uses a fixed conversation reply broker while model-directed tool networking remains disabled. The app server rechecks current session and team authority after asynchronous reply checks, so an old authorization cannot append after revocation.

## What to Tell Your User

The supported design requires an explicitly provisioned, sealed single Linux host with its real Team signing identity, no verified peers, and a selected account that passes the confinement checks. Normal startup only reads the existing sealed generation. The reviewed candidate must remain pinned with automatic update application disabled. The sealed-mode design and source review have converged and focused synthetic checks pass, but actual native serving proof is blocked under ACT-1767; member readiness has not been demonstrated. Pooled or uncertain machine setups remain unavailable until message custody can move safely between hosts. If the machine cannot provide that boundary, the agent explains the actual blocker. An interrupted message stays pending until its reply is confirmed. An unknown outcome is not automatically resent.

## Summary of New Capabilities

Codex private-session readiness, isolated account and session state, and replies limited to the current conversation.

## Evidence

Source and guard review converged through 295e2777 after six ordinary design rounds, the authorized recovery reopening, and the authorized bounded single-host round. Identity and Engine reviewed the final fallback and symlink checks; the final revision changes only the privacy-enabled test fixture and received concurrence. This is design and source evidence, not release approval.

The focused synthetic evidence combines two receipts, rather than claiming one full run: on 8ea the compiler passed and the 15-file unit batch passed 345 cases with two failures caused by an incomplete bootstrap fixture object; on 295e2777 the compiler passed and the entire changed unit file passed 19 cases. The other fourteen unit files are byte-identical and contribute 328 passing cases, for 347 unique focused unit cases across the combined receipts. The final revision also passed 61 HTTP cases in two files, four lifecycle cases, and compiler emission. The lifecycle uses real signing identity, a held lifetime lock, the seal, the existing coordinator, Never-Silent monitoring and the pending-inbound store; native Codex behavior remains synthetic.

The durable wrapper log records the exact emission label with exit 0 at 07:04:45. The watchdog killed the parent at the same instant before its final summary. Recovery read the durable result without rerunning the checks and verified source identity and compiled-file modification times. Earlier f114 failed with two compiler errors and f1b1 with four unit failures. Those causes were corrected and independently reviewed; their failed receipts are superseded by the corrected checks, not erased.

The latest model-free Linux attempt was refused with `native/native-exit-nonzero`. Binding readback is unknown. Metadata comparison is partial; individual older modification times were observed, but no actual failure cause was recorded. No socket-length diagnosis is established. The Chief requires a disposable Linux reproduction before any further attempt on the development agent. The full account-backed Linux serving fixture remains unexecuted. Its local-signer-only receiving fixture still needs fresh pins for the whole transitive build and fresh driver review. The nineteen Linux broker transport checks, full required suite, actual serving denial and authorized reply, recovery, seal-aware restore and physical handset acceptance remain release gates. These are execution requirements, not unresolved design choices. <!-- tracked: ACT-1767 -->
