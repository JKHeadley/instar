# Side-effects review for the Telegram diagnostic deadline

**Change class:** Change class: correction — corrects: observed: the Studio recorded 31 Telegram diagnostic timeouts in 37 calls on December 6 and the existing deadline left queue work running — surface: uncertain Telegram delivery diagnostics and the shared model queue

The change gives the diagnostic's existing deadline a cancellation signal. The server propagates it through the existing shared queue and the Lifeline process uses it for its local request. Receipt classification, authorized retries, and the one-consult-per-origin reservation use the existing paths. Telegram delivery or format logic does not depend on the diagnosis. Driving spec is [Telegram message origin, section 6.2 item 9](../../docs/specs/telegram-message-origin.md). This is a narrow, reversible correction. Studio telemetry on December 6 showed 31 provider timeouts across 37 calls during the previous 24 hours, all on the same Codex CLI fast route.

- **Over-block.** At expiry, the caller signals cancellation to queued and running diagnostic work. A provider answer before expiry still uses the same durable recording path. The consult has always ended at thirty seconds.
- **Under-block.** A provider that ignores cancellation can still take its slot until it returns. The call site still resolves on time. The deployed Codex CLI provider enables its existing abort handler.
- **Layer and authority.** The Telegram origin service owns the deadline, the general queue owns waiting and transport cancellation, and the provider owns stopping its process. The model remains advisory under the [signal-vs-authority principle](../../docs/signal-vs-authority.md). A deadline is an existing resource bound and adds no judgment rule or new authority.
- **Interactions.** A waiting abort removes one queued item and detaches its listener. The queue combines caller cancellation with its existing preemption signal after dispatch. In-flight capacity is released when provider work actually settles. An expired completion cannot supply a successful diagnostic to the existing store.
- **External surfaces.** This changes the lifetime of work sent to the model provider. No new operator action, messaging capability, transport send, or persisted state schema is introduced.
- **Multiple machines.** Each model queue remains machine-local because it owns only work executing on that host. Origin custody, receipt evidence, and the durable diagnostic reservation keep their existing ownership and replication behavior.
- **Rollback.** Revert the code. No data repair or migration is required.

The queue tests exercise waiting and in-flight cancellation. The origin-service tests exercise the exact 30-second boundary and advisory disposition. Existing lifecycle coverage exercises held-message replay and preservation of authored text.
