# Side effects of clearer machine addresses

- **Over-blocking.** The existing HTTP requirement covers empty, whitespace-only and non-string destinations. Direct router calls now enforce the same required field. Current production direct callers that name their own machine remain valid.
- **Under-blocking.** The router can tell when a destination is absent or a local lookup failed. It cannot know which remote machine the sender intended. The sender identifies it. Explicit peer authentication and timeout handling stay in the transport path.
- **Abstraction and authority.** This is structural input validation under the hard-invariant exception in docs/signal-vs-authority.md. The send route and the router share the implementation. The existing local resolver's terminal refusal supplies the evidence for the new notice.
- **Interactions.** Current failure persistence, sender notifications and holder retry behavior remain in effect. The synchronous response adds guidance only after a terminal same-agent local lookup miss.
- **External surfaces.** An invalid send returns a message naming the required field. A terminal local lookup still returns a persisted attempt with phase `failed`. Its response also includes the failure code and destination guidance. An incomplete reply header asks the sender to identify the origin machine.
- **Cross-machine behavior.** The check runs on the originating machine. Explicit machine and wildcard routing, signed generation binding, and receiver verification follow their existing paths. There is no new replicated state.
- **Rollback.** Revert the code. Existing envelopes, reply references and machine records retain their existing format.

An independent fresh-context reviewer concurred after reviewing the source and five focused test files. Runtime verification awaits the machine test turns.
