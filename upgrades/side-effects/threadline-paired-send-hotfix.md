# Side-effects review for the temporary verified Threadline send path

The Trust Journey grant and the mutual verification record each answer a different question. The grant decides permission for the operation. The pairing identifies the recipient. See [Signal vs Authority](../../docs/signal-vs-authority.md). Directory names, discovery hints and bearer writable settings supply no authority.

The explicit temporary path rejects aliases, incomplete pairings, unsupported thread options and credential-bearing requests. Ordinary sends continue through the existing approval system. The current scope accepts text only on an explicitly named authenticated existing thread. A reply that must carry an explicit inbound message ID still uses the ordinary route. Enforced negotiator mode, warm-bound threads and any active status-only revival stop the temporary route because an asserted session name supplies no proof.

The operation gate and pinned transport remain the enforcing layers. The one-use admission binds the exact content, thread, full address, key digest, pairing generation, policy revision and lease. Both checks are needed. The same owner policy is re-read at dispatch. No fallback can route a standing request to a different destination.

The boot flag and admission record are local to the serving machine. Existing verified-pairing and Trust Journey records use their existing stores. The lease requirement and boot-local admissions make retries after a restart or a machine move require fresh admission. State changes made before a retry are read again.

The route reports local socket submission and writes a structured fingerprint, pairing ID and message ID event without message content. Live delivery evidence is collected separately. Disabling the opt-in and restarting reverses the launch change. A code rollback can revert the complete temporary patch without altering any pairing or owner approval records.
