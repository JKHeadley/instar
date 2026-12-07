# Side-effects review draft for Telegram launch privacy

Date: December 4, 2026

Change class: correction — corrects: observed: a Telegram session for a sole owner lost ordinary access after reader evidence expired — surface: Telegram session startup and its access notice

## Decision surface

The Telegram adapter changes the reader estimate by using confirmed administrative bot identities. MemoryPrivacy still decides the session audience, and the current sandbox applies that scope. The shared interactive launch path requests fresh proof before reusing or starting a session. A count above one or a verified non-owner speaking in the actual forum overrides an explicit private-group setting for access decisions. The existing retirement path closes a wider session that no longer matches. The boot recovery path also has to verify the saved audience before handing off a queued first prompt.

## Over-block and under-block

An unfamiliar bot or an unreliable count can still leave a sole owner in limited access. This is preferable to treating the account as verified based on its name. An explicitly configured group loses ordinary access on a conclusive estimate above one, which can count an unverified account that is actually a bot. A clean owner-bound result can restore the setting. The Bot API estimate does not supply an atomic group roster, so a membership change after observation remains possible. Instar's existing shared result applies when the API cannot validate an observation.

## Authority and interactions

The bot count is evidence for the existing privacy authority. Bot identity comes from the agent's provider credential or its own Telegram service registration and from Telegram's matching membership response. A failed check cannot erase a recorded conflict. A later check that returns a newer conclusive result supersedes an older result. Inbound and launch checks use the exact forum key. A direct message, a phone event, a replay, and an unverified forward supply no forum membership evidence.

The scope notice is fixed, emitted for a saved restricted incarnation, and uses the server automation origin. It does not grant model output reply authority. The attempt is bounded, and failure does not stop bootstrap or cause another session launch. A failed or delayed Telegram delivery may delay what the person sees. There is no new recurring monitor.

## Machines and rollback

The active serving process uses its existing Telegram credentials to verify that forum. Its private-group contradiction persists in its existing privacy state. A process on a new serving machine attempts a fresh observation before starting a conversation there. The existing origin delivery path determines the machine that can send the notice. The persisted conflict and pending-injection fields are additive. Older code does not enforce the saved conflict, so before rollback, inspect the currently serving machine for contradicted private-group settings. Stop affected forum launches until an authorized operator removes those exceptions and the resulting scope has been verified. The separate roster follow-up covers transferring a conflict between machines when Telegram cannot be reached.

## Class-Closure Declaration

The unbounded-self-action class is inapplicable. The membership check runs on inbound or startup. Any resulting retirement uses the existing audience-change path, and the startup notice occurs once per scoped session. The correction adds no recurring job or retry loop.

## Second-pass review

**Reviewer:** Independent exact-tree Codex reviewer

The reviewer concurred on implementation tree `c30e44d3ab9563dcb1cd7703116f2c86909a7d22`. All 192 focused tests passed on that tree. Live delivery evidence requires an isolated Telegram test group with both an owner-only and a shared case. Check that the scoped session's first visible startup line states the limit and that the first message reaches a session with the expected saved scope.
