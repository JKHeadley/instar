---
title: "instar reflect and instar route find an engine for their internal checks the way the server does"
slug: antigravity-parity-batch3
date: 2026-12-04
author: echo (echo-gemini-support)
status: draft
parent-principle: "Framework-Agnostic — and Framework-Optimizing"
eli16-overview: ../eli16/antigravity-parity-batch3.eli16.md
tracks: "Antigravity parity gap G7 (handoffs/agy-parity-scan-20261203.md); Chief of Staff 273947ad (2026-12-04 07:02): Tier 2 with a spec, PR by Fri 18:00 PT"
review-convergence: "2026-12-04T16:46:16.258Z"
review-iterations: 6
review-completed-at: "2026-12-04T16:46:16.258Z"
review-report: "docs/specs/reports/antigravity-parity-batch3-convergence.md"
related-work-review-sha256: 783c79c381b4e54e1b93f35ebddf401aeb8144a80e7e05202ee825a2ec588e0d
approved: true
approved-by: "echo (agent), 2026-12-04 08:47 PST, after reading the convergence report including its post-convergence mechanical edits (confirmed by the code reviewer: no rule, test or message changed). Agent-approved: no constitution amendment and no CODEOWNERS path. Scope from Chief of Staff 273947ad (batch 3 at Tier 2) and Justin, telegram topic 145625 message 152860."
---

# reflect and route: the server's fallback engines for internal checks

## 1. Problem

Two operator commands need a quick model call to do their work. `instar reflect` reviews how a job went; `instar route` classifies a task before choosing a model for it. Both build an "intelligence provider" (the object that makes that one internal call) for the agent's own engine only.

Some engines never serve Instar's internal calls:
- **Antigravity**, because Google's terms do not allow it to be used for an agent's background work.
- **Grok**, because its usage pool cannot be observed, so internal traffic must not draw on it.

On an agent whose main engine is one of these, both commands always got "no provider". `reflect` then told the person to install the Claude CLI, even on an agent that does not run Claude. `route` exited with an error.

The server already solved this at boot. `internalFallbackCandidates` (src/core/internalProviderGap.ts) lists the other enabled engines that do serve internal calls. For an engine that never serves them, it adds every other engine on the machine that builds and holds a sign-in. The two commands never used any of this.

The owner's words this serves (Justin, telegram topic 145625, message 152860, 2026-12-01 21:02 PST): for the "quick decision" infra needs, "a light model via any other route such as Gemini api, pi, codex, etc.".

## 2. Design

A new module, `src/core/internalCommandProvider.ts`, gives the two commands the server's chain. It adds one rule of its own, narrower than the server's: an unlisted engine asked first on an Antigravity or Grok agent counts as widened (below).

### 2.1 The chain, in order

On an Antigravity or Grok agent, an engine asked first (`route --framework X`, `INSTAR_FRAMEWORK`) that the agent's list does not hold counts as widened. It needs the same sign-in evidence and the same Pi model pin as a widened fallback, and it is built the way a fallback is built (detection, never a configured path), or it is skipped. Claude is never widened, so a Claude asked first on such an agent is never built, even with no engine list and a Claude sign-in on the machine. A command-line choice never gets around the eligibility rules.

"The agent's engine" below is the engine the agent's server sees: the config file's `sessions.framework`, else the first engine in the list, else Claude (`agentFrameworkAsServerSees`). If a second read of the file fails, the loaded value is kept (it came from the same file), unless it equals this shell's `INSTAR_FRAMEWORK`, when only the engine list decides. So an Antigravity agent stays Antigravity, and Claude never becomes its last step through a failed read. It never comes from this shell's `INSTAR_FRAMEWORK`, which every session sets to its own engine: inside a Grok topic session a Claude agent would otherwise read as Grok and widen to every signed-in engine. This assumes the server itself was started without that variable, as the service launcher does; a server started by hand from a session shell would see the session's engine.

1. **The engine asked first.** This is the engine `reflect` runs on (`INSTAR_FRAMEWORK`, else the agent's engine), or the one named with `route --framework`. If it builds a provider, it is used, built exactly as before. One exception: a Claude this agent forbids is never built, even when asked first (section 2.3).
2. **The server's candidate list.** `internalFallbackCandidates` is called with the AGENT's own engine (`sessions.framework`), its `enabledFrameworks`, the supported engines, the server's preference order (`INTERNAL_FRAMEWORK_PREFERENCE`) and `claudeForbidden`. The engine already asked in step 1 is not asked again. The server's list never includes the agent's own engine, because the server asks it first. So when a command asked another engine first, the agent's own engine is tried next, if it serves internal calls and is not a forbidden Claude.
   - **Widening follows the agent, never a flag.** A widened candidate (one the person did not enable) is offered only when the agent's own engine never serves internal calls. `route --framework grok-build` on a Codex agent therefore opens no extra engines.
   - A widened candidate is tried only when both of the server's sign-in checks pass (`hasUsableInternalLogin` and `widenedFallbackLoginPresent`). Claude is never a widened candidate.
   - **Pi's model.** A Pi engine runs on the server's choice of model: the configured one, except that a widened Pi on an Antigravity agent runs only on what `agyOnlyInternalModelPin` returns. That rule refuses a model whose name marks it as Anthropic, and refuses an unset model (Pi's own default may be Anthropic). When it returns null, Pi is skipped.
3. **The server's last step, narrowed.** Claude, while this agent does not forbid it, but only when the agent's own engine serves internal calls. For an Antigravity or Grok agent Claude is never widened and never a hidden default, "neither widened nor as a hidden default" (antigravity-ai-pro-lane §5.3), even with no `enabledFrameworks` list. A Claude the owner put in that agent's `enabledFrameworks` is the one exception: it is an ordinary listed candidate, exactly as on the server (`internalFallbackCandidates`: "An ENABLED claude-code above is still used"), and its message is Claude's own. Claude is never built twice.
4. **Nothing serves.** The message fits the engine and the command:
   - Claude keeps each command's existing text. `reflect` still names `sessions.claudePath`. `route` keeps "Check that the framework binary is installed and resolvable", because `route` never reads `claudePath`.
   - Antigravity: Antigravity can't run these checks (Google's terms), and Instar couldn't start another AI that may do them for this agent on this machine. The agent's free internal Gemini key can't do this check either (section 2.2). The message states what happened and promises nothing: a build can fail for reasons a sign-in would not fix, and a Pi with an Anthropic model is refused.
   - Grok: the same, without the Gemini sentence.
   - Never a menu of routes: "never a list of routes in front of the owner" (Justin, 2026-12-01 21:05, quoted in `internalProviderGap.ts`). Which AI to set up is the agent's own internal-route plan's choice, not this message's.
   - A Claude this agent forbids, asked first, was never tried. So the message follows the agent's own engine (`messageFramework`) and never says "install Claude".
   - Any other engine: its CLI is not installed or set up (for Pi: installed with a model chosen).
   - No message tells a non-Claude agent to install Claude, promises a setup, or asks the person to edit a file. The word is "found": a sign-in check that could not be read counts as not found.

When the chain falls back, each command prints one plain line naming what served: `reflect` to stdout, dimmed; `route` to stderr, so its JSON output stays clean.

### 2.2 Why the internal Gemini key is not a route for these commands

The server's internal Gemini key (antigravity-ai-pro-lane §5.3) accepts only text the owner or the agent wrote (`ownerAuthoredOnly` in `GeminiInternalProvider`). All three of these commands' calls are classified as reading untrusted text in `LLM_ROUTING_INJECTION_EXPOSURE`:
- `JobReflector` reads job output;
- `TaskClassifier` and `OverrideDetector` read a task description.

So the key refuses them ("not-owner-text"), on the server as well as anywhere else. The commands must not add an `authorship: 'owner'` claim to get past this: the CLI cannot prove who wrote the text, and agent sessions call both commands with text from user messages and job output. The commands therefore have exactly the routes the server has for these same calls. The message says so plainly instead of promising a setup.

- **Basis:** antigravity-ai-pro-lane D30 and D75. On the free tier Google may use the inputs, and the owner consented only to owner-side text going to this key.
- **What lifts it:** the owner widening that consent through the key's existing one-ask flow, or the key moving off the free tier. Either would then also need a code change here: the CLI chain has no internal-key candidate, so adding one is a prerequisite. That is tracked under CMT-2698, not built in this PR. <!-- tracked: CMT-2698 -->
- **Date:** in force since the parent spec's approval. Recorded here 2026-12-04.

A first draft of this spec added a loopback relay to the agent's server for this case. Round 2 found the key would refuse the relayed calls too, so the relay was removed rather than shipped as a route that cannot serve.

### 2.3 How each engine is built

- **The engine asked first** is built exactly as before:
  - `reflect`: on `resolveFrameworkBinaryPath`, the shared fence that never hands one engine another engine's binary.
  - `route`: on `frameworkBinaryPaths[framework]`, never `sessions.claudePath`.
- **A fallback engine** is built the way the server builds it (`fallbackBinaryPath`):
  - Claude on the fenced Claude binary. On a machine where Claude is not detected that path is the bare name `claude`, which "builds" and then fails at call time, so the caller's floor applies. The server does the same, so this is parity; Claude is reached only on an agent that has not forbidden it.
  - Every other engine on no path at all, so the factory's own detection decides whether that program is installed. A bare name would "build" a program that is not there.
  - A configured per-engine path is not used for a fallback, so a misplaced entry (Codex's slot naming the Antigravity binary) cannot turn a fallback into a run of another engine.
- **The Claude binary is fenced by the engine `claudePath` came from**, which is the loaded engine, shell override included (`configuredFramework: sessions.framework`), never the agent's engine from the file. `loadConfig` fills `claudePath` from the loaded engine, so inside an Antigravity session it holds the agy binary. The fence trusts `claudePath` only when that loaded engine is Claude, so the agy program can never run under Claude's label (the ROUND-22 impersonation class). `agentFrameworkAsServerSees` is used only for widening and the message.
- **Codex's exec-json switch** is passed as before: `route` reads the project's `.instar/config.json`, and `reflect` uses its default resolver.

### 2.4 One rule for both commands, every engine

Both commands now run every engine through this chain, Claude included. What changes for agents that worked before:
- **When the engine asked first builds, nothing changes.** That is the case for every agent whose own CLI is installed.
- **An engine asked first that differs from the agent's own** (`route --framework X`, or `INSTAR_FRAMEWORK` in `reflect`), or a Pi with no model chosen, now falls back to the agent's own engine and its other enabled engines, where before both commands failed. An agent whose configured engine is missing still stops earlier, at config load (`checkFrameworkPrerequisite`), as it always has.
- **A Claude asked on an agent that forbids Claude** (`INSTAR_FRAMEWORK=claude-code`, or `route --framework claude-code`) is no longer built; the agent's enabled engines serve instead. This matches the server, which refuses that build process-wide.
- `reflect` no longer builds a failing engine twice.

### 2.5 Where the CLI and the server still differ, on purpose

- **The account a fallback Codex uses.** The default `CODEX_HOME` sign-in, with no account resolver. This is the same as the server's fallback loop, which builds fallbacks without `resolveAccount`.
- **The exec-json switch.** The CLI passes it to a fallback Codex. The server's fallback loop does not (G16, section 6).
- **No move at call time, as on the server.** The first engine that builds serves. If its call fails (an expired sign-in behind a present file, say), the caller's own floor applies, as before this change: `TaskClassifier` falls back to "unclassified", `OverrideDetector` to "no override", and `JobReflector` to "no reflection". The server's own fallback loop makes the same choice at boot. Moving a failed call on to the next approved engine was built and reviewed in rounds 3 and 4, then taken out of this PR: each round found new edges in it (a refusal turning into another engine's answer, an engine shut out for the whole run, races at exhaustion). It is a tracked follow-up with its own spec. <!-- tracked: CMT-2698 -->

## 3. Security

- **No new reach for any engine.** The chain is the server's own list and rules, applied by the agent's engine. It grants no engine anything the server would not.
- **Widening to a signed-in engine the owner did not list.** For an Antigravity or Grok agent only, the chain may use another engine signed in on this machine, on its default account. That is the owner's own direction for these agents' internal calls, quick-decision calls served by "a light model via any other route such as Gemini api, pi, codex, etc." (Justin, telegram topic 145625, message 152860, 2026-12-01 21:02 PST), and the server already does it at boot. This change applies the same rule to two commands; it adds no account and spreads no credential.
- **Claude for someone who did not choose it.**
  - The Claude-forbidden rule (`isCodexOnly`) now applies to every step, including the engine asked first.
  - The Claude last step never applies to an Antigravity or Grok agent.
  - Tests cover each case, through both the pure chain and the real wiring.
- **The model Pi runs.** For a widened Pi on an Antigravity agent, the pin refuses a model named as Anthropic and an unset model. It is a name check: a model that routes to Claude under another name (`openrouter/auto`, say) is not caught by it. That gap is the server's too, and this change does not widen it. It is tracked as parity item G17 under CMT-2698. <!-- tracked: CMT-2698 -->
- **A binary of the wrong engine.** Built per section 2.3. The fence guards Claude, and every other fallback engine uses detection only.
- **Secrets.**
  - The sign-in checks read no secret values, with one exception: the Gemini CLI check opens `~/.gemini/oauth_creds.json` to see whether a token field is non-empty. It never keeps, logs or prints the value.
  - The messages name engines, never paths or tokens.
- **Which Codex account.** A widened Codex uses the default `CODEX_HOME` sign-in without the server's quota brake, as the server's own fallback loop does (section 2.5).

## 4. Tests

- `tests/unit/internalCommandProvider.test.ts`:
  - **The pure chain:**
    - the engine asked first is used first;
    - an Antigravity agent falls back to a signed-in engine and never asks Antigravity twice;
    - Claude is never widened while forbidden;
    - Claude is never a hidden default for an Antigravity or Grok agent with no list;
    - the Claude last step applies, last, for a Codex agent with no list;
    - a forbidden Claude asked first is never built;
    - widening follows the agent's engine, never a flag;
    - an engine asked first is never asked again;
    - when another engine was asked first, the agent's own engine is tried next;
    - a forbidden Claude asked first gets the message for the agent's own engine;
    - a Claude asked first on an Antigravity agent with no list is never built;
    - an unlisted engine asked first on an Antigravity agent needs a sign-in, is built like a fallback, and gets the Pi model pin;
    - a Claude asked first on an Antigravity or Grok agent gets that agent's message, never "install Claude";
    - a failed second config read keeps the loaded engine unless it is the shell's override, and an Antigravity agent with no list then never builds Claude;
    - a Claude the owner listed on an Antigravity agent is tried as listed and keeps Claude's message;
    - the Claude binary is fenced by the loaded engine: inside an Antigravity shell a Claude agent never runs the agy binary as Claude;
    - the agent's engine is read from the config file and engine list, never `INSTAR_FRAMEWORK` (a Claude agent inside a Grok session stays Claude);
    - both commands are wired to that engine check and that message choice (source assertions);
    - the Antigravity and Grok messages state what happened, promise nothing and list no routes;
    - enabled Claude is used;
    - a widened engine without a sign-in is skipped;
    - a sign-in check that throws skips only that engine;
    - an engine that serves internal calls does not widen;
    - a probe that throws counts as unavailable.
  - **The real wiring (`resolveCliInternalProvider`):**
    - `isCodexOnly` forbids Claude even when Claude is asked first;
    - a widened Pi on an Antigravity agent gets exactly the configured non-Anthropic model, and is skipped with an Anthropic or unset model;
    - an enabled Pi keeps its configured model;
    - only the engine asked first is built as the primary;
    - a widened engine without a sign-in is never built;
    - `fallbackBinaryPath` returns the fenced path for Claude and no path for any other engine.
  - **Every message, for both commands:** none tells a non-Claude agent to install Claude, promises a setup, or names a file to edit, and each command keeps its own Claude text.
- **Unchanged suites run against this tree:** `internal-provider-gap`, `route-command-framework-resolution`, `claudepath-impersonation-sweep`, `framework-id-ratchet`, and `framework-list-drift`.
  - The framework-name baseline is lowered by two, because `reflect` lost two framework-name literals.
- These run on a test machine (the Mac mini or the M5) under a Studio Turns GO, with the log kept whole.

## 5. Rollout and rollback

- **Rollout.** Live on release, for the two CLI commands. There is no switch, because a switch would leave Antigravity and Grok agents on a path that always fails.
- **Rollback.** Revert the commit. No state is written, so nothing needs migrating or cleaning up.

## 6. Out of scope, with reason

- **The server's own last Claude step for an Antigravity or Grok agent with no list.** The server has the same hidden-default gap this spec closes for the CLI. It is a change to the server boot path that needs its own test, tracked under CMT-2698 (parity item G15). <!-- tracked: CMT-2698 -->
- **The server's fallback loop building fallbacks without the exec-json switch or an account resolver.** Section 2.5 records the difference. It is tracked as G16 under CMT-2698. <!-- tracked: CMT-2698 -->
- **Sharing one Pi-pin helper with `antigravityWiring.internalFallbackPlan`.** The CLI calls `agyOnlyInternalModelPin`, the same rule the server's plan calls, so the two cannot drift on the rule itself. Only the few lines of wiring around it are repeated.

> **Carrier (frozen excerpt — the work every tracked marker in this spec points at):** <!-- tracked: CMT-2698 -->
> **CMT-2698** — "Follow-ups <!-- tracked: CMT-2698 --> left by Antigravity parity batch 3: G15, remove the server's hidden last Claude step for an Antigravity or Grok agent with no engine list; G16, give the server's fallback loop the exec-json switch and the account resolver; G17, make the Pi model check catch Claude under another name; G18, a spec for moving a failed internal call on to the next approved engine without turning a refusal i"
> (Regenerate `docs/specs/carriers/antigravity-parity-batch3.json` with `node scripts/refresh-carrier-ledger.mjs antigravity-parity-batch3 CMT-2698`. The excerpt is cut at the ledger's length; the full commitment also lists the internal-key candidate for the CLI chain and the 7-day check after release.)

## Symbols and states (Verify the State, Not Its Symbol)

- **"Can be asked": a built provider.**
  - The symbol is a non-null provider from the build.
  - For the engine asked first, the state claimed is that its CLI is configured. For a fallback engine, the factory's own binary detection must also find the program, so an absent program does not build.
  - It does not claim the call will succeed. A signed-out or rate-limited engine fails at call time, and the caller's existing floor applies (section 2.5).
  - Corroboration: the factory and the detection are the ones the server uses for the same fallback.
- **"A sign-in is here": the widened-engine evidence.**
  - The symbol is the server's two presence checks.
  - When they cannot be read, the engine counts as "not found" and is skipped. Skipping is the least harmful action, because it never uses an engine the person did not set up.
  - The no-provider message says "found", not "is", so an unreadable check never produces a false "not installed".
  - For Pi the checks pass without looking at a file: its only evidence is a configured model, which the build requires.
- **"This uses X" is a build-time statement.** The note names the engine that built. If a call on it then fails, the caller's floor applies and the command's own output shows that result.
- **Unmeasurable.** A build or probe that throws counts as "not usable here". The chain moves on and never invents a provider. If nothing is left, the command prints the honest no-provider message and does nothing else.

## Decision points touched

| Decision point | Classification | Basis |
|---|---|---|
| Which engines are tried, and in what order | invariant; basis: external-constraint; evidence: the order is the server's `internalFallbackCandidates` output for the agent's engine and list, and the operator-set `INTERNAL_FRAMEWORK_PREFERENCE` | The CLI applies the server's operator-set order; it adds no ranking of its own. |
| Widening follows the agent's own engine, never a command-line choice | invariant; basis: external-constraint; evidence: the server widens on `sessions.framework` only; a flag is a routing choice, not the owner's engine choice | A flag cannot widen the fallback list. On an Antigravity or Grok agent an unlisted engine asked first counts as widened (sign-in, fallback build, Pi pin; Claude never). On an agent whose own engine serves internal calls, an engine named with `--framework` or `INSTAR_FRAMEWORK` is used as before this change: the operator named it in that run, and this PR does not narrow that existing behavior (recorded exception). |
| Claude is never built while `claudeForbidden` (`isCodexOnly`), including when asked first | invariant; basis: external-constraint; evidence: the operator's `enabledFrameworks` list is the authority on Claude (Justin 2026-05-23, codex-only guard), and the server refuses that build process-wide | Reads the operator's choice; no judgment. |
| No Claude last step and no widened Claude for an Antigravity or Grok agent; a Claude the owner listed stays a candidate | invariant; basis: external-constraint; evidence: antigravity-ai-pro-lane §5.3: "Claude is never a route here, neither widened nor as a hidden default"; `internalFallbackCandidates` keeps an enabled Claude | An approved design rule, applied as written, with the owner's own listing honored as on the server. |
| A widened engine is tried only with both sign-in checks passing | invariant; basis: external-constraint; evidence: the person did not enable it, so only a sign-in they already made on this machine may serve (Justin, topic 145625 message 152860, "any other route"); the server applies the same pair | It never sets up or uses an engine the person did not sign in to. |
| A widened Pi on an Antigravity agent runs only on the pinned model, or not at all | invariant; basis: external-constraint; evidence: `agyOnlyInternalModelPin` is the server's D20 rule that no Anthropic model serves an Antigravity agent through Pi | Reused unchanged. |
| The internal Gemini key is not offered to these commands | invariant; basis: external-constraint; evidence: the owner's consent covers only owner-side text (antigravity-ai-pro-lane D30, D75), enforced by `ownerAuthoredOnly`; `LLM_ROUTING_INJECTION_EXPOSURE` marks all three components as reading untrusted text | The key's own rule, applied where it already applies on the server; lifted only by the owner widening the consent (section 2.2). |
| The first engine that builds is used; a failed call falls to the caller's floor | invariant; basis: external-constraint; evidence: the server makes the same choice at boot (its first engine that builds serves every internal call), and each of the three callers already returns its fixed fallback value on a failed call | Parity with the server. Moving a failed call on is a tracked follow-up <!-- tracked: CMT-2698 --> (section 2.5). |
| A build or probe that throws counts as unavailable | invariant; basis: enumerable-domain; evidence: a build either returns a provider or does not; a throw carries no provider | The chain moves on; nothing is invented. |

## Fixed limits

fixed-limits: none. The change adds no rates, counts, sizes, timeouts or thresholds.

## Multi-machine posture

- **The chain:** stateless and computed once per command run, on the machine where the person runs the command. It reads that machine's own binaries, CLI sign-ins and config. Nothing is stored, so nothing replicates or strands when a conversation moves.
  machine-local-justification: physical-credential-locality impossible-because="the-engines-tried-are-the-cli-binaries-and-sign-ins-installed-on-the-disk-where-the-command-runs" permanence=permanent
- **The one-line notes and messages:** printed to the terminal of that one run, so there is no shared notice surface and no second voice.

## Frontloaded Decisions

- Tier 2 with this spec (Chief of Staff 273947ad, 2026-12-04 07:02).
- The CLI serves the server's own chain, with the server's own rules. The internal Gemini key is not a route for these commands, because its owner-text rule refuses them on the server as well (section 2.2).
- No Claude last step for an Antigravity or Grok agent, following antigravity-ai-pro-lane §5.3. The server's own copy of that gap is G15, fixed separately.
- One rule for both commands and every engine (section 2.4).
- No switch: the fix is live on release (section 5).
- `route` keeps routing for the engine asked; only its classifier uses the chain.

## Open questions

*(none)*

## Maturation plan

This is a default-on correction to two operator CLI commands. It adds no switched-off feature.

- **test-agent-live:** before merge:
  - the suites in section 4 run on a test machine on this exact tree;
  - both real commands run on a throwaway Antigravity-only test agent, on this tree under a Studio Turns GO, through the three cases in the graduation criterion. Case (a) runs on a test machine that holds a Codex sign-in: a pre-merge proof with no case that returns a result is not a pass.
  - Results are recorded in the parity scan notes for gap G7.
- **dev-agent-live:** live on the development agent from the release that carries it.
- **fleet:** the same release, ungated. Before this change, both commands always failed on an Antigravity or Grok agent, so there is no working behaviour to protect with a soak.
- **graduation criterion:** three cases pass through both commands on a throwaway Antigravity-only agent, before merge and within 7 days of release:
  - Before merge (above), and again within 7 days of the release on the released package, on a throwaway Antigravity-only test agent, run three cases through both `instar reflect` and `instar route`:
    - (a) a signed-in Codex on the machine;
    - (b) only the server's internal Gemini key;
    - (c) nothing at all.
  - Pass: (a) shows a real answer from the serving engine for each command, not only the note naming it. For `route`, the classification is not "unclassified". For `reflect`, a reflection is written. The engine's own call log shows the call. (b) and (c) print the plain Antigravity message, with no Claude call and no Antigravity call.
  - Results are recorded in the parity scan notes for gap G7. The 7-day check after release is a tracked commitment with a deadline, opened when the PR merges. <!-- tracked: CMT-2698 -->
- **dark-window:** none; the change is live on release.
- **ladder:** not applicable: two operator CLI commands that failed outright before the change.

## Related work

```related-work-json
{
  "observedAt": "2026-12-04T15:08:00Z",
  "paths": [
    "src/core/internalCommandProvider.ts",
    "src/commands/reflect.ts",
    "src/commands/route.ts",
    "src/core/internalProviderGap.ts"
  ],
  "keywords": [
    "internal provider",
    "fallback",
    "reflect",
    "route",
    "antigravity",
    "internalFallbackCandidates",
    "claudeForbidden"
  ],
  "semanticScope": "How the instar reflect and instar route CLI commands choose an engine for their one internal model call when the agent's own engine never serves internal calls (Antigravity, Grok).",
  "mergedLookbackHours": 192,
  "sources": {
    "open-projects": {
      "coverage": "checked",
      "evidence": "GET /projects on the Studio agent server lists 31 projects (29 active or paused, 2 archived); each record was searched for Antigravity, Gemini, Grok, framework, reflect, route, internal provider and fallback. None concerns the internal-call engine chain or these two commands; the two keyword hits (Isolate Pull-Request Test Workers on 'fallback', Meeting-transcript analysis skill on 'framework') are unrelated.",
      "locator": "evidence:studio-projects-api-2026-12-04T15:05Z",
      "matchCount": 0,
      "matches": []
    },
    "open-specs": {
      "coverage": "partial",
      "evidence": "docs/specs on origin/main 967c0f10 searched by name (reflect, route, internal-provider, antigravity, agy, grok, pi, framework routing, intelligence) and by content (internalFallbackCandidates, internalProviderGap, INTERNAL_FRAMEWORK_PREFERENCE, claudeForbidden, isCodexOnly, agyOnlyInternalModelPin, widenedFallbackLoginPresent, hasUsableInternalLogin, resolveFrameworkBinaryPath, instar route, instar reflect, commands/route.ts, commands/reflect.ts), then read for whether they decide which engine serves an internal call. dev:claim-check (run with npx tsx, no dist in this checkout) listed 593 keyword hits, almost all on the word 'route'; its PR scan failed on a GitHub error, so PRs were scanned separately below.",
      "locator": "repo:docs/specs",
      "matchCount": 12,
      "matches": [
        {
          "ref": "repo:docs/specs/antigravity-ai-pro-lane.md",
          "decision": "reuse",
          "reason": "Defines the widened candidate list for an Antigravity agent, the two sign-in checks, the Pi model pin and the rule that Claude is never widened; this change calls those rules unchanged from the two CLI commands."
        },
        {
          "ref": "repo:docs/specs/provider-fallback-default-policy.md",
          "decision": "reuse",
          "reason": "Origin of INTERNAL_FRAMEWORK_PREFERENCE and the off-Claude default for internal components; this change passes the same constant into the server's candidate list."
        },
        {
          "ref": "repo:docs/specs/provider-substrate-live-wiring.md",
          "decision": "reuse",
          "reason": "Defines the process-level claudeForbidden gate from enabledFrameworks; the CLI never sets that process guard, so it passes isCodexOnly(enabledFrameworks) explicitly, the same test."
        },
        {
          "ref": "repo:docs/specs/grok-build-framework-integration.md",
          "decision": "extend",
          "reason": "Its item 14 made route and reflect use the agent's own engine and the shared per-framework binary fence; this change adds the server's fallback chain after that engine and keeps the same fence per candidate."
        },
        {
          "ref": "repo:docs/specs/token-audit-completeness.md",
          "decision": "reuse",
          "reason": "Threads the Codex exec-json resolver into route and reflect; this change moves that read into the per-candidate build without changing it."
        },
        {
          "ref": "repo:docs/specs/cloud-key-internal-calls.md",
          "decision": "set-aside",
          "reason": "Configures Claude child sign-in in route and reflect after loadConfig; untouched here, and the fallback's Claude step inherits it."
        },
        {
          "ref": "repo:docs/specs/per-component-framework-routing.md",
          "decision": "set-aside",
          "reason": "Per-component routing and fallback inside the server's IntelligenceRouter; the two CLI commands do not use the router, and this change does not touch it."
        },
        {
          "ref": "repo:docs/specs/gemini-payg-metered-lane.md",
          "decision": "set-aside",
          "reason": "A metered Gemini door served by the server; the CLI does not open the server's secret store, so the vault-held doors stay server-only (spec section 2)."
        },
        {
          "ref": "repo:docs/specs/APPRENTICESHIP-STEP2-GEMINI-RUNTIME-ADAPTER-SPEC.md",
          "decision": "set-aside",
          "reason": "An older audit noting route and reflect defaulted to Claude; that was fixed by the Grok integration's item 14, which this change builds on."
        },
        {
          "ref": "repo:docs/specs/FABLE-MODEL-ESCALATION-SPEC.md",
          "decision": "set-aside",
          "reason": "Covers model tiers that route chooses for the routed engine; this change leaves the routing target and its tiers alone and changes only the classifier's provider."
        },
        {
          "ref": "repo:docs/specs/REVIEWER-DOOR-REWIRING-SPEC.md",
          "decision": "set-aside",
          "reason": "Mentions claudeForbidden for the spec-converge reviewer doors; a different caller with its own door choice."
        },
        {
          "ref": "repo:docs/specs/statesync-writer-agnostic-reconciler.md",
          "decision": "set-aside",
          "reason": "Names instar reflect only as a writer of evolution state; nothing about which engine reflect calls."
        }
      ],
      "limit": "Candidate specs were selected by filename and by literal symbol and phrase strings, then read for meaning; a spec governing the same choice in entirely different vocabulary could be missed. Convergence reports under docs/specs/reports were matched by content but not read."
    },
    "open-prs": {
      "coverage": "checked",
      "evidence": "Changed-file lists of all 308 open pull requests (fetched one by one through the REST files endpoint after a bulk query returned a GitHub 502) searched for internalCommandProvider.ts, commands/reflect.ts, commands/route.ts and internalProviderGap.ts, plus related provider files and titles for the keywords. None touches the four files. Three open Antigravity parity fixes touch other Antigravity surfaces.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 3,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4233",
          "decision": "set-aside",
          "reason": "Antigravity peer calls send credentials only to guarded addresses; a different parity gap in antigravityWiring and peer readings, no shared file."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4230",
          "decision": "set-aside",
          "reason": "Watchdog recovery for Antigravity sessions' processes; unrelated to the internal-call engine chain."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4229",
          "decision": "set-aside",
          "reason": "Test-only isolation of the Antigravity one-shot spawn semaphore; no overlap with these commands."
        }
      ]
    },
    "recently-merged-prs": {
      "coverage": "checked",
      "evidence": "All 249 pull requests merged since 2026-11-26 searched the same way (changed-file lists through the REST files endpoint, plus titles). One touches internalProviderGap.ts; one introduced a sign-in check this change reuses. None touches commands/reflect.ts or commands/route.ts.",
      "locator": "https://github.com/JKHeadley/instar/pulls",
      "matchCount": 2,
      "matches": [
        {
          "ref": "https://github.com/JKHeadley/instar/pull/4209",
          "decision": "extend",
          "reason": "Introduced the Antigravity framework, the widened candidates in internalProviderGap.ts, widenedFallbackLoginPresent and the Pi pin for the server; this change brings that same chain to the two CLI commands."
        },
        {
          "ref": "https://github.com/JKHeadley/instar/pull/3904",
          "decision": "reuse",
          "reason": "Introduced hasUsableInternalLogin so internal gates never route to a signed-out engine; the CLI chain calls it unchanged for widened candidates."
        }
      ]
    },
    "project-registry": {
      "coverage": "checked",
      "evidence": "Studio commitment registry (2697 records) searched for open Antigravity items; five are pending. This spec's tracking commitment is among them; the others are separate parity, account or credential work.",
      "locator": "evidence:echo-commitments-antigravity-2026-12-04T15Z",
      "matchCount": 3,
      "matches": [
        {
          "ref": "evidence:CMT-2697",
          "decision": "reuse",
          "reason": "The Chief of Staff's Tier 2 assignment of Antigravity parity batch 3 with a spec; this spec is that work."
        },
        {
          "ref": "evidence:CMT-2596",
          "decision": "set-aside",
          "reason": "Status question on overall Antigravity parity; this change closes one gap (G7) that the answer will cite."
        },
        {
          "ref": "evidence:CMT-2692",
          "decision": "set-aside",
          "reason": "Remaining work from the Antigravity peer credential fix; unrelated surface."
        }
      ]
    }
  }
}
```
