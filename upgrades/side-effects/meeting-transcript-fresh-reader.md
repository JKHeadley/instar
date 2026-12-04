# Side-Effects Review — Meeting-transcript fresh reader (bounded adapter + reply contract)

**Version / slug:** `meeting-transcript-fresh-reader`
**Date:** `2026-12-03`
**Author:** `echo (session echo-needs-you-only-real-asks)`
**Second-pass reviewer:** `independent general-purpose reviewer subagent (fresh context, given the code and the contract, not my conclusions)`
**Change class:** `Change class: capability — ladder: not applicable: a library with no caller; the fresh-read route that calls it is integrated separately by Jobs and Projects`

## Summary of the change

Adds the fresh-reader slice of `docs/specs/meeting-transcript-analysis-skill.md` §3:

- `src/core/MeetingTranscriptFreshReader.ts`: the agreed request and reply types, one reply validator shared by every engine, and `runMeetingFreshReader`, which makes exactly one hardened model call per request. Claude runs with reviewer hardening (reviewer model pin, no tools, the reply JSON schema). Codex runs with `noLocalTools` and exec-json forced on. Gemini runs with the new tool-free mode. instar-native has no engine in this codebase and answers `no-hardened-reader`.
- `src/core/geminiToolFreeProfile.ts` + `GeminiCliIntelligenceProvider` `noLocalTools` support: an admin-tier deny-all policy, `-e none`, an MCP allow-list naming no real server, `--skip-trust` for a private one-call scratch folder, and the prompt on stdin only. The call refuses before any spawn when the flags are missing or a system policy could override the deny.
- `geminiSpawn.ts`: optional `cwd` and `stdin` (unused by every existing caller).
- Under `strictModelPin`, the Gemini provider no longer sleeps and retries or swaps model on a capacity error; it throws with the retry hint.
- Registry entries for the new LLM component `MeetingTranscriptFreshRead`, including its row in `docs/LLM-ROUTING-REGISTRY.md`. The reader names engines through the `frameworkFacts` constants, never quoted ids.
- The design document gains its `## Related work` block and review stamp, which the commit gate has required since that rule landed after the document converged. No design change.

It does not touch the route, the journal or the finish code.

The release note is `upgrades/next/meeting-transcript-fresh-reader.md` (patch). It tells the user nothing changes for them yet and names the one behaviour change for existing callers: Gemini under a strict model pin no longer retries.

## Decision-point inventory

- **Hardened-or-refuse, per engine:** a fail-closed floor. Either the call runs with tools structurally off, or no call is made. This is a security floor, not a judgment.
- **Reply validation:** a parser contract. It decides only whether the reply is the reader's own well-formed answer (the code matches, coverage is complete, ranges are inside the transcript). It never judges the reply's content.
- **Failure classification:** timeout, exit or error, plus an optional retry hint. This is a signal to the route, which owns any retry.

## 1. Over-block

- A Gemini install whose machine has any `.toml` in the system policy folder, or a system settings file naming `adminPolicyPaths`, gets no Gemini reader. That is deliberate: the deny-all rule could be ignored or tied there. The route picks another engine.
- A reply wrapped in prose around the JSON is refused (`not-json`). Only bare JSON or a single fenced block is accepted, per the agreed contract.
- No other legitimate input is refused that I could identify.

## 2. Under-block

- **Gemini user-level hooks, settings and skills still load:** `~/.gemini/settings.json` and user skill folders. Skills are reached through a tool, which the deny-all rule removes. Hooks run outside the model, on tool events that cannot happen under deny-all. This is still recorded as a capability gap.
- **Not proven against a live Gemini model:** no Gemini sign-in on the machines can serve it. The command-line sign-in route on the Laptop is retired by Google, and the one metered key is restricted to its own lane. The guarantee rests on the policy engine's documented deny semantics and the argv tests.
- **Claude:** JSON-schema output together with an empty tool set has no live run in this change.

## 3. Level-of-abstraction fit

Hardening lives in the providers (Gemini `noLocalTools`, the existing Codex `noLocalTools`, the existing Claude reviewer hardening). The reader only selects it. That way any later caller with outside text can reuse the Gemini tool-free mode. The validator sits with the reader because the contract is the reader's.

## 4. Signal vs authority compliance

The reader holds no blocking authority over agent behaviour. Its refusals are a security floor that only withholds outside text from an unhardened model. Its outcomes (`bad-reply`, `provider-failed`, `no-hardened-reader`) are signals the route acts on. No brittle content check decides anything: validation is structural (the code, ranges, coverage, fields).

## 4b. Judgment-point check (Judgment Within Floors standard)

No static heuristic is placed at a competing-signals decision point. Engine choice and retries belong to the route.

## 5. Interactions

- **Spawn cap:** calls go through `buildIntelligenceProvider` (spawn cap and breaker). A cap refusal is classified as `error`, never `timeout`.
- **Gemini capacity policy:** unchanged for every caller without `strictModelPin`. Under a strict pin, one attempt is made and the retry hint is surfaced.
- **Codex:** the reader forces exec-json, so the plain mode (prompt in argv and in errors) is never used, whatever the agent's `codexExecJson` setting.
- **Claude forbidden:** a construction-time `ClaudeForbiddenError` becomes `no-hardened-reader` (`engine-forbidden`).

## 6. External surfaces

None for users or other agents until the route calls this. The Gemini argv for ordinary (non-`noLocalTools`) calls is unchanged, and a test pins that.

## 6b. Operator-surface quality (Operator-Surface Quality standard)

No operator surface touched.

## 6c. Delight the user (Delight the User standard)

No screen touched.

## 7. Multi-machine posture (Cross-Machine Coherence)

Machine-local by design: each call is a one-shot on the machine that runs it. The Gemini support probe is per process: only a flag-probe success is cached, and the system policy and settings checks run before every call. No durable state is created. The scratch folder is removed after each call.

## 8. Rollback cost

Revert the commit. No migration, config or state is involved. Gemini callers without `strictModelPin` are unaffected either way. A direct Gemini caller that sets `strictModelPin` now fails at once on a capacity error instead of retrying (§5); today every strict-pin caller routes to Codex, so none changes.

## Conclusion

Ready for integration once the focused tests pass on the pushed head. The open gaps are listed in §2 and go to Jobs and Projects with the patch.

## Second-pass review (if required)

An independent reviewer read the code against the contract and found seven issues:

1. Gemini folder trust would refuse every tool-free call.
2. Codex plain mode could put the prompt in argv.
3. In-provider retries and model swaps broke "one call".
4. A Claude timeout was classed as `exit`.
5. A provider construction error was thrown instead of returned.
6. The Gemini probe was cached for the whole process, including failures, and system settings policies were unchecked.
7. instar-native has no engine.

1 to 6 are fixed in this change, each with a test. 7 is a capability gap; Jobs and Projects confirmed `no-hardened-reader` for it (message 3644acae).

A second fresh reviewer then checked the fixes:
- Fixes 1 to 6 hold.
- It found one new defect. Under a strict pin, an exhausted Gemini model reported the model-switch pause ("retry after 1s") instead of Gemini's own reset time.
- Fixed: the hint is now parsed from Gemini's output, and a model switch with no parsed time carries no hint. A test covers a "reset after 7h" reply.

Concur after fixes.

A third fresh reviewer read the exact staged tree before the commit (e5f26829) and concurred. Its non-blocking notes: §8 overstated "unaffected" for strict-pin Gemini callers (now corrected), and the retry hint can be read from stderr text on an ordinary exit (a hint only, read by the route). The commit pre-check then asked for the routing-registry row, the engine constants and the design document's Related work block, all added in this change.

## Evidence pointers

- `tests/unit/meeting-transcript-fresh-reader.test.ts`
- `tests/unit/gemini-tool-free-profile.test.ts`: runs the real provider against a recording stand-in binary.
- Mac mini focused runs:
  - Round one: 183 passed, 0 failed (14:24, 3 Dec).
  - Round two, after the review fixes: 84 passed (14:35).
  - Final tree cc8d8520: 44 + 6 passed (18:02). A full compile with exit 0 is proven at 18:06:08 (dist rebuilt by the test setup, which stops the run on any compile error).

## Class-Closure Declaration (display-only mirror)

No agent-authored-artifact defect — not applicable.
