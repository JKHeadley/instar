# Give a busy server time to recover

The Studio lost the verification it was running when the watchdog restarted a live server after several missed health checks. The lease already allows three minutes for a brief stall. This change lets an operator give Lifeline the same amount of time to wait for a still-live server. Lifeline continues to check regularly so it can detect recovery promptly.

Set monitoring.lifelineLiveServerMissLimit to 18 in the Studio configuration when the candidate is approved for activation. The limit is a count, so three minutes is approximate. A successful check clears the count. The Studio uses the configured limit even during its wake grace period. Machines with no setting retain the existing rules. A confirmed dead process still takes the immediate recovery path, and fresh sync markers and CPU starvation can still defer a restart up to 30 misses. Invalid limits fall back to the current behavior and warn at startup.

## Side effects

The existing supervisor still owns recovery. Health and liveness probes remain inputs. An intentional delay can keep a wedged but live server unavailable for roughly two additional minutes. The new setting applies to the Lifeline reading that local configuration, and it leaves lease fencing unchanged. An operator can remove the setting and reload Lifeline to restore the old behavior. No data migration is involved. Before activating during a verifier run, demonstrate that the exact package can replace Lifeline while preserving the server and verifier attempt.
