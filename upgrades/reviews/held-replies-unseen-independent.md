# Independent Review: Held Replies Unseen

Reviewer: incident_evidence, independent child agent. Review date: 2026-12-03 UTC.

## Assessment

Concur with the narrow Tier 1 repair, subject to the limitations below being stated in the side-effects artifact. Reviewed the complete runtime diff and the new unit, integration, and lifecycle assertions. This review did not independently execute tests; execution results belong to the build record.

The original rejection retains authority. The added observation stores no withheld content, does not replay it, and routes directly to a truthful notice rather than account swapping or session recovery. A later delivered real reply settles the observation. Repeated failures retain the first deadline. Released requests stay released. Both legacy conversational sends and the native origin policy callback are covered, with explicit native destination mapping for the issues chat.

## Constitutional Findings and Disposition

- Structure beats Willpower (`docs/STANDARDS-REGISTRY.md`, article of that name): the missing edge was structural. Delivered acknowledgments close the original monitor, but subsequent rejected replies were invisible to it. Recording rejection repairs the observation rather than depending on another reminder. Addressed.
- Verify the State, Not Its Symbol (same registry): a submitted answer is not a delivered answer. The rejection marker and later verified delivery distinguish the two. Addressed.
- Close the Loop (same registry): the notice makes a later undelivered answer visible after an earlier acknowledgment. It does not claim the underlying task is complete. Addressed for the specified failure.
- The Body and the Mind and `docs/signal-vs-authority.md`: the new branch acts on a concrete delivery fact and sends a fixed truthful notice; it never revises the review verdict or evaluates content using brittle rules. Compliant.
- Constitutional Traceability — No Unconstitutional Work (same registry): this repair has an indisputable fit under the articles above. No amendment or protected-file change is required.

## Limits That Must Remain Explicit

Correlation is conversation-level, not request-level. An explicit conversational send rejected much later can reopen the latest answered user obligation, including an older request. The notice therefore correctly says an answer in this conversation was held; it must not assert that the particular original request remains substantively unanswered. Automation is excluded in the legacy path; the native boundary relies on its existing attested producer-kind distinction.

Coverage follows the existing Never-Silent enablement and local observation posture. Echo's development-agent gate enables it by default, but this change does not turn that feature on fleet-wide or supply new replication. A holder lacking the local inbound obligation cannot invent one, so cross-machine local-history gaps remain a limitation of the surrounding monitor, not something this patch proves solved.

The lifecycle test invokes the observation seam directly; the HTTP integration test covers route admission. Together these establish useful layering, but the lifecycle test alone is not proof of a real platform send. Preserve that distinction in reported evidence.

## Tier

Tier 1 is proportionate: a narrow reversible addition to an existing observation mechanism, no new content authority, credential handling, durable external replay, or configuration migration. The user-facing notice is an intentional side effect and its one-notice behavior is explicitly tested.

## Assessment of Automated Constitutional Findings

Reviewed `.instar/state/build/constitution-check.json` and the subsequent source changes independently.

1. **Verify the State, Not Its Symbol:** Partially addressed. The notice no longer asserts an unverified acknowledgment. Remaining correlation is intentionally conversation-level; do not describe the old request as proven unanswered. Native `producerKind: session` does not by itself distinguish a scheduled LLM session from an interactive one, so native scheduled output can still reopen an old obligation. This is a coverage/false-positive limitation requiring explicit classification evidence or an exclusion if scheduled native sends use that producer kind.
2. **Close the Loop:** The code retains the existing convention that any real delivered agent reply settles the conversation. This patch does not establish semantic replacement-answer delivery. Acceptable as a narrow delivery observation claim, not as proof that the substantive task completed. No held output is stored or replayed.
3. **Judgment Within Floors:** Addressed by comparing rejection time with the latest inbound acceptance. Newer input permits ordinary engine diagnosis. The ordinary recovery path can redrive original user input; that is not replaying the rejected output, which is never retained. Reopened answered obligations have null text. A test should pin that newer input can reach the judge.
4. **A Refusal Stays a Refusal:** Not fully addressed by this patch. The original negative verdict stays negative, but observation remains disabled when the existing feature is off, and no local obligation means no loss notice. The registry says verified-operator refusals are ALWAYS loud. This is an existing surrounding coverage gap; the patch improves the observed Echo path but cannot claim universal compliance. The artifact must explicitly assess this unresolved finding.
5. **Live-User-Channel Proof Before Done:** Remaining verification requirement. The article requires user-role channel evidence for user-facing behavior. Honest labeling of unit/integration/lifecycle results avoids a false claim but does not satisfy that requirement. Obtain a throwaway test-as-self channel roundtrip before claiming full completion; do not use Justin as the tester.

Updated review disposition: source design is acceptable within its stated existing monitor scope; completion evidence still needs the live-channel proof above, and native scheduled-session classification needs verification. No constitutional amendment is proposed.

## Final Source Re-review

The final native policy wrapper excludes sealed automated envelopes and sessions recognized by the existing scheduled-session classifier. The added native scheduled regression pins that exclusion without altering the negative verdict. This resolves the scheduled-session concern above within the existing attested-envelope contract.

The watcher now inspects the final open obligation's rejection marker instead of comparing timestamps. This preserves arrival order when a newer inbound message has the same millisecond timestamp and permits diagnosis for that newer input. Withheld output is never stored, so normal recovery may redrive user input but cannot replay the held output.

Concur with the final source design. Live proof remains a separate verification requirement. A signed agent-owned user sending into an isolated demo Telegram channel, received through a real TelegramAdapter poller and processed through built Never-Silent wiring and the real HTTP routes, followed by an actual bot notice read by that user, is genuine user-channel evidence. A deterministic injected reviewer verdict is acceptable fault injection when named explicitly; it proves rejection handling, not model quality. Record the actual inbound ID, rejected HTTP result, notice receipt/thread target, and settlement by a later delivered reply. A generic bot-to-bot send or manually fabricated inbound log row would not provide that evidence.
