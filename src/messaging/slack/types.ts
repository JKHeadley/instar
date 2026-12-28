/**
 * Slack adapter types — configuration, messages, events, and rate limit tiers.
 *
 * CONTRACT-EVIDENCE: EXEMPT — this change is type-only (adds the optional
 * `permissionGate.testCast` config shape); it touches NO Slack Web-API request
 * or response contract, so no live-API contract test applies.
 */

// ── Configuration ──

/**
 * Workspace mode determines default behaviors:
 * - "dedicated": Workspace created for the agent. Auto-join channels, respond to all messages.
 * - "shared": Pre-existing workspace. Don't auto-join, only respond when @mentioned.
 */
export type SlackWorkspaceMode = 'dedicated' | 'shared';

/**
 * When the agent responds to messages:
 * - "all": Respond to every message in channels the agent is in.
 * - "mention-only": Only respond when @mentioned (or in DMs).
 */
export type SlackRespondMode = 'all' | 'mention-only';

export interface SlackConfig {
  /** Bot token (xoxb-...) from OAuth installation */
  botToken: string;
  /** App-level token (xapp-...) for Socket Mode connection */
  appToken: string;
  /** Workspace ID (T...) */
  workspaceId?: string;
  /** Workspace name for display */
  workspaceName?: string;
  /**
   * Authorized Slack user IDs (U...).
   * REQUIRED — fail-closed. Empty array = reject all messages.
   */
  authorizedUserIds: string[];
  /**
   * Workspace mode — sets defaults for autoJoinChannels and respondMode.
   * "dedicated" (default): auto-join on, respond to all.
   * "shared": no auto-join, mention-only.
   */
  workspaceMode?: SlackWorkspaceMode;
  /**
   * Whether the bot automatically joins new public channels.
   * Default depends on workspaceMode: true for dedicated, false for shared.
   * Requires the channels:join scope.
   */
  autoJoinChannels?: boolean;
  /**
   * When the agent responds to messages in channels.
   * Default depends on workspaceMode: "all" for dedicated, "mention-only" for shared.
   * DMs always use "all" mode regardless of this setting.
   */
  respondMode?: SlackRespondMode;
  /**
   * Outbound GFM→mrkdwn formatter mode (roadmap 0.1). Default `'mrkdwn'` —
   * agent-authored GitHub-flavored markdown is converted to native Slack
   * mrkdwn at the outbound chokepoint (so `**bold**` renders bold instead of
   * as literal asterisks). Flip to `'legacy-passthrough'` for byte-for-byte
   * pre-formatter behavior (the rollback lever, mirroring
   * `telegramFormatMode`). Callers that already author mrkdwn opt out
   * per-call via `sendToChannel(..., { formatMode: 'legacy-passthrough' })`.
   * See src/messaging/slack/SlackMrkdwnFormatter.ts.
   */
  formatMode?: 'mrkdwn' | 'legacy-passthrough';
  /** Audio file transcription provider */
  audioTranscriptionProvider?: 'groq' | 'openai' | 'local';
  /** Stall detection timeout in minutes (default: 5) */
  stallTimeoutMinutes?: number;
  /** Promise follow-through timeout in minutes (default: 10) */
  promiseTimeoutMinutes?: number;
  /** System channel IDs */
  lifelineChannelId?: string;
  dashboardChannelId?: string;
  /**
   * Message log retention in days (default: 90).
   * Set to 0 for unlimited (not recommended for GDPR compliance).
   */
  logRetentionDays?: number;
  /** Prompt Gate config */
  promptGate?: {
    ownerId?: string;
    relayTimeoutSeconds?: number;
  };
  /**
   * Slack org permission gate (Slice 0). DARK by default — when unset, no gate is
   * attached. `observeOnly: true` logs what the gate WOULD decide for every
   * authorized message without blocking (for FP-rate measurement). `enforce: true`
   * is reserved for a later phase (do not enable before the observed FP-rate is good).
   * See docs/specs/SLACK-ORG-INTEGRATION-SPEC.md.
   */
  permissionGate?: {
    observeOnly?: boolean;
    enforce?: boolean;
    /**
     * Sanctioned live-test-workspace scenario cast (roadmap 0.3 entry condition).
     * The July-2026 lesson: the cast must NEVER live in the production user
     * registry (`users.json`) — the fixture-identity guard refuses it there, and
     * a registry rebuild silently dropped it once already. Carried HERE, in the
     * same config block as the workspace tokens, the cast shares the workspace
     * config's lifecycle: a users.json rebuild can never remove it again.
     *
     * Scope (fail-closed): entries resolve ONLY while the adapter's VERIFIED
     * connected team id (`auth.test`) equals `workspaceId`. Partition invariant:
     * each `slackUserId` MUST match the fixture-identity markers
     * (`users/testIdentityMarkers.ts`) — a non-fixture UID is refused at load.
     * The production registry always takes precedence on resolution.
     *
     * Self-declaration (fail-closed): the block MUST set `testWorkspace: true` —
     * without it the whole cast is IGNORED (zero principals, one loud log line,
     * no production effect). Sanctioning a live-test cast is a deliberate opt-in,
     * never an implicit side effect of the block being present.
     */
    testCast?: {
      /**
       * Required self-declaration. The cast loads NOTHING unless this is `true`
       * (fail-closed to ignoring the block; the production registry is unaffected).
       */
      testWorkspace?: boolean;
      /** The live-test workspace/team id (T…) the cast is scoped to. */
      workspaceId?: string;
      /** The cast seats (max 12). `slackUserId` must be a fixture-marker id. */
      principals?: Array<{ slackUserId: string; name?: string; orgRole: string }>;
    };
  };
  /**
   * Conservative ambient "should I speak?" gate (Slack considered/ambient mode,
   * §5.2). DARK by default — when unset OR `enabledChannelIds` is empty, NO gate is
   * attached and undirected messages are dropped exactly as today (mention-only).
   * The gate runs ONLY for an explicitly-opted-in channel and fails to silence.
   * It may add the fixed `eyes` reaction, meaning only “seen and considered” — never
   * ownership, approval, or a promise of follow-up. Do not opt in a channel where
   * that reaction convention would imply commitment.
   * See docs/specs/SLACK-ORG-INTEGRATION-SPEC.md §5.2.
   */
  ambientContribution?: {
    /** Channel IDs (C…) explicitly opted into proactive contribution. Default: none. */
    enabledChannelIds?: string[];
    /** Hard shared cap on unsolicited messages/reactions per channel per window. Default: 1. */
    maxProactivePerChannel?: number;
    /** Rolling rate-limit window in ms. Default: 1800000 (30 min). */
    windowMs?: number;
    /** Conservative confidence floor (0-1) for an LLM speak/react verdict. Default: 0.85. */
    minConfidence?: number;
  };
  /**
   * Threads-as-first-class-sessions (Slack org §5.3). A Slack thread is the real
   * analog of a Telegram forum topic — a continuous, focused conversation. When a
   * channel is opted in here, a message carrying a `thread_ts` routes to / resumes a
   * session keyed on that thread (`<channelId>:<thread_ts>`), isolated from the
   * channel's root session and from sibling threads — exactly mirroring Telegram's
   * topic→session model.
   *
   * MIGRATION-SAFE / OPT-IN: when unset (the default) OR a channel is not listed,
   * routing is byte-for-byte unchanged — every message (threaded or not) folds into
   * the single channel-keyed session, exactly as today. A thread root message itself
   * (no `thread_ts`) always routes to the channel session; only replies *inside* a
   * thread get their own session.
   * See docs/specs/SLACK-ORG-INTEGRATION-SPEC.md §5.3.
   */
  threadSessions?: {
    /**
     * Channel IDs (C…) where thread replies spin up their own isolated session.
     * Default: none. A channel absent from this list keeps today's channel→session
     * behavior for every message.
     */
    enabledChannelIds?: string[];
    /**
     * Escape hatch: enable thread→session routing for EVERY channel (ignores
     * enabledChannelIds). Default false. Use with care — this changes routing for all
     * existing channels at once.
     */
    allChannels?: boolean;
  };
}

// ── Slack API Types ──

export interface SlackMessage {
  ts: string;
  user: string;
  text: string;
  channel: string;
  thread_ts?: string;
  files?: SlackFileInfo[];
  reactions?: Array<{ name: string; users: string[] }>;
  subtype?: string;
  /** Set when a bot (including this agent) posted the message. */
  bot_id?: string;
  /** Set when the agent deliberately did not take the message (mention-only
   *  channel, not addressed to it) — never counts as a user awaiting a reply. */
  unaddressed?: boolean;
}

export interface SlackUser {
  id: string;
  name: string;
  real_name?: string;
  profile?: {
    display_name?: string;
    email?: string;
    image_48?: string;
  };
  tz?: string;
  is_bot?: boolean;
}

/** How Slack itself labels a conversation: a channel (public or private) shows '#', a DM or group DM does not. */
export type SlackChannelKind = 'channel' | 'dm' | 'group-dm';

export interface SlackChannel {
  id: string;
  name: string;
  is_archived: boolean;
  is_private: boolean;
  is_im?: boolean;
  is_mpim?: boolean;
  num_members?: number;
  topic?: { value: string };
  purpose?: { value: string };
}

export interface SlackFileInfo {
  id: string;
  name: string;
  mimetype: string;
  url_private: string;
  size: number;
  filetype?: string;
}

// ── Socket Mode Types ──

export interface SocketModeEnvelope {
  envelope_id: string;
  type: 'events_api' | 'interactive' | 'slash_commands' | 'disconnect';
  payload: Record<string, unknown>;
  retry_attempt?: number;
  retry_reason?: string;
  accepts_response_payload?: boolean;
}

export interface SocketModeDisconnect {
  type: 'disconnect';
  reason: 'too_many_websockets' | 'refresh_requested' | 'link_disabled' | 'warning';
  debug_info?: Record<string, unknown>;
}

export interface SocketModeConnectionInfo {
  ok: boolean;
  url: string;
  /** Approximate time in seconds the connection has been open */
  approximate_connection_time?: number;
}

// ── Interaction Types ──

export interface InteractionPayload {
  type: 'block_actions' | 'message_action' | 'view_submission';
  user: { id: string; name: string };
  /** The workspace the press came from. */
  team?: { id: string } | null;
  channel?: { id: string; name: string };
  message?: { ts: string; text: string };
  actions?: InteractionAction[];
  trigger_id?: string;
}

export interface InteractionAction {
  action_id: string;
  type: string;
  value?: string;
  text?: { type: string; text: string };
  block_id?: string;
}

// ── Rate Limit Tiers ──

/** Slack API rate limit tiers (requests per minute). */
export enum RateLimitTier {
  /** ~1 req/min — conversations.create, conversations.archive */
  Tier1 = 1,
  /** ~20 req/min — reactions.add, reactions.remove */
  Tier2 = 20,
  /** ~50 req/min — chat.postMessage, conversations.history */
  Tier3 = 50,
  /** ~100 req/min — users.info, auth.test */
  Tier4 = 100,
}

/**
 * Rate limit tier assignment per Slack API method.
 * Methods not listed default to Tier3.
 */
export const SLACK_API_TIERS: Record<string, RateLimitTier> = {
  // Tier 1 — very restricted
  'conversations.create': RateLimitTier.Tier1,
  'conversations.archive': RateLimitTier.Tier1,
  'conversations.unarchive': RateLimitTier.Tier1,
  'conversations.rename': RateLimitTier.Tier1,
  'conversations.setTopic': RateLimitTier.Tier1,
  'conversations.setPurpose': RateLimitTier.Tier1,

  // Tier 2 — moderate
  'reactions.add': RateLimitTier.Tier2,
  'reactions.remove': RateLimitTier.Tier2,
  'pins.add': RateLimitTier.Tier2,
  'pins.remove': RateLimitTier.Tier2,
  'chat.update': RateLimitTier.Tier2,

  // Tier 3 — standard (also the default)
  'chat.postMessage': RateLimitTier.Tier3,
  'chat.postEphemeral': RateLimitTier.Tier3,
  'conversations.history': RateLimitTier.Tier3,
  'conversations.list': RateLimitTier.Tier3,
  'conversations.info': RateLimitTier.Tier3,
  'conversations.members': RateLimitTier.Tier3,
  'files.getUploadURLExternal': RateLimitTier.Tier3,
  'files.completeUploadExternal': RateLimitTier.Tier3,

  // Tier 4 — generous
  'auth.test': RateLimitTier.Tier4,
  'users.info': RateLimitTier.Tier4,
  'users.list': RateLimitTier.Tier4,
  'apps.connections.open': RateLimitTier.Tier4,
};

/** Get the rate limit tier for a Slack API method. Defaults to Tier3. */
export function getTier(method: string): RateLimitTier {
  return SLACK_API_TIERS[method] ?? RateLimitTier.Tier3;
}

// ── Pending Prompt ──

export interface PendingPrompt {
  promptId: string;
  channelId: string;
  messageTs: string;
  createdAt: number;
  sessionName?: string;
}
