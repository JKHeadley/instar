# Side-effects review: Antigravity parity, batch 3 (reflect and route internal provider)

**Tier:** 2, with the spec `docs/specs/antigravity-parity-batch3.md` (Chief of Staff 273947ad, 2026-12-04 07:02). The precommit risk floor rated the first Tier 1 declaration under its floor ("new config key added"): the added lines include `route`'s existing read of the project's `.instar/config.json` for the Codex exec-json switch, moved into the per-candidate build unchanged. The code was not reshaped around the detector. About 160 lines of source: one new pure module plus small call-site changes in two CLI commands, and one new test file. Parity gap G7 in `.instar/state/handoffs/agy-parity-scan-20261203.md`, verified against the code.
- Review history: the Tier 1 rounds (round 3 CONCUR on diff 94823c50) covered the first version. Tier 2 spec convergence, round 1 (2026-12-04 07:09-07:15: constitution check with 6 flags, six internal lenses, Codex cross-model; Gemini CLI not signed in) found 7 design issues, all fixed. Round 2 (07:24) found that the loopback relay added in round 1 could not serve its intended case (the internal Gemini key refuses these callers' untrusted text), so it was removed; a throwing sign-in check now skips only its engine.
- Tests: run on a test machine on this exact tree before commit (spec section 4).

**Change class:** correction — corrects: observed: `instar reflect` and `instar route` asked only the agent's own framework for an internal provider, so on an Antigravity- or Grok-primary agent both failed, and reflect told the person to install the Claude CLI — surface: both commands use the server's own fallback candidates and give an engine- and command-specific message when none serves

## What changes
1. **`src/core/internalCommandProvider.ts`** (new).
   - `resolveInternalCommandProvider` (pure):
     - the engine asked first, unless it is a Claude this agent forbids;
     - then `internalFallbackCandidates` for the AGENT's engine, without the engine already asked, skipping a widened door that has no sign-in;
     - then Claude, only while not forbidden and only for an agent engine that serves internal calls.
   - `resolveCliInternalProvider` wires the server's inputs (`isCodexOnly`, both sign-in checks, the server's Pi model rule) and marks each build as primary or fallback.
   - `fallbackBinaryPath`: Claude on the fenced binary, other engines on detection.
   - `internalFallbackNote` and `noInternalProviderMessage` (per engine and command; the Antigravity message says why the internal Gemini key can't do these checks).
   - A sign-in check that throws skips only that engine.
2. **`src/commands/reflect.ts`.** Every engine goes through the resolver; the engine asked first is built exactly as before. Then the per-engine message.
3. **`src/commands/route.ts`.** Same order, and the classifier only. The routing target is unchanged. Notes go to stderr.
5. **Round 3 to 6 additions.** `agentFrameworkAsServerSees`: the agent's engine comes from the config file and engine list, never INSTAR_FRAMEWORK; a failed second read keeps the loaded engine unless it equals the shell's override. `messageFramework`: a Claude asked first that was never tried gets the agent engine's message. An unlisted engine asked first on an Antigravity or Grok agent is widened (sign-in, fallback-style build, Pi pin); Claude is never widened or a hidden default; a Claude the owner listed stays a candidate, as on the server. The Antigravity/Grok message states what happened and promises nothing. Both commands fence the Claude binary by the engine `claudePath` came from: the loaded engine, shell override included (round 5 briefly used the agent's own engine; round 6 reverted it because that reopened the ROUND-22 impersonation). The agent's own engine is used only for widening and the message. A move-to-next-engine-on-failure step was built in round 3 and removed in round 4 as scope growth; it is a tracked follow-up (CMT-2698).
4. **`scripts/framework-name-ratchet-baseline.json`.** Lowered by 2 (reflect.ts lost two framework-name literals).

New framework-id literals in src: none. Stage-B certified closure: no certified file edited.

## Behaviour changes to know about
- **When the engine asked first builds:** nothing changes, on any agent.
- **When it does not (Antigravity, Grok, or any engine whose CLI is missing):** the agent's other enabled engines; then, for Antigravity and Grok, other signed-in engines on the machine. One line says which served.
- **A Claude asked on an agent that forbids Claude** is no longer built; the agent's enabled engines serve. This matches the server.
- **Never used:**
  - Claude while forbidden, or as a hidden default for Antigravity or Grok;
  - Antigravity itself;
  - a widened Pi on an Antigravity agent with an Anthropic or unset model.

## Not in this batch
- **G15, under CMT-2698:** the server's own last Claude step for an Antigravity or Grok agent with no list.
- **G16, under CMT-2698:** the server's fallback loop builds fallbacks without the exec-json switch or an account resolver.
- **The Pi-pin rule** is already shared (`agyOnlyInternalModelPin`); only a few wiring lines are repeated.

## Signal vs authority
No new authority. The CLI reads the server's own list and rules.

## Risks considered
- **Claude used for someone who did not choose it.** The forbidden rule now applies to every step, and there is no Claude default for Antigravity or Grok. Both are tested in the pure chain and in the wiring.
- **An absent or misplaced engine binary.** Fallbacks use detection, as the server does.
- **Rollback:** revert this commit. No state is written.

## Class-Closure Declaration (display-only mirror)
Not applicable. No self-triggered action: these are operator-invoked commands choosing a provider for one call.
