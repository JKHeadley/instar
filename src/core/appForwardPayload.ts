/** Pure app-forward envelope parsing shared by canonical inbound custody and
 * the app pool. This leaf has no host/service imports, including type imports.
 * It recognizes the envelope; delivery still verifies body, sender and authority. */
export type AppUrgent = 'stop' | 'pause';

/** Only the fields recognized here. Event-specific consumers supply their full
 * event type; parsing does not invent validation of fields such as text. */
export interface AppForwardEvent {
  kind: 'message' | 'media-message';
  conversationKey: string;
  messageId: string;
  senderRole?: unknown;
  text?: unknown;
}

export interface AppForwardPayload<Event extends AppForwardEvent = AppForwardEvent> {
  kind: 'app-forward';
  /** The stored, signed event, not just its id. */
  event: Event;
  /** The phone's request (`deviceId\0requestId`): delivery events derive from it. */
  seed: string;
  ownerName: string | null;
  memoryPersonId: string | null;
  /** Kept only for a confirmed owner event when the forward names no scoped sender. */
  ownerConfirmed?: true;
  urgent?: AppUrgent;
  /** A team sender always scopes a stop to their own conversation. */
  stopScope?: 'conversation';
}

/** A forward as a queue row or a mesh command carries it. Null for anything that isn't one. */
export function parseAppForward<Event extends AppForwardEvent = AppForwardEvent>(payload: unknown): AppForwardPayload<Event> | null {
  let v: unknown = payload;
  if (typeof v === 'string') {
    try { v = JSON.parse(v); } catch { return null; } // @silent-fallback-ok — not a forward; the caller answers for it
  }
  if (!v || typeof v !== 'object') return null;
  const p = v as Record<string, unknown>;
  if (p.kind !== 'app-forward' || !p.event || typeof p.event !== 'object' || typeof p.seed !== 'string') return null;
  const ev = p.event as { kind?: unknown; conversationKey?: unknown; messageId?: unknown; senderRole?: unknown };
  if ((ev.kind !== 'message' && ev.kind !== 'media-message') || typeof ev.conversationKey !== 'string' || typeof ev.messageId !== 'string') return null;
  return {
    kind: 'app-forward', event: p.event as Event, seed: p.seed,
    ownerName: typeof p.ownerName === 'string' ? p.ownerName : null,
    memoryPersonId: typeof p.memoryPersonId === 'string' ? p.memoryPersonId : null,
    ...(p.ownerConfirmed === true && typeof p.memoryPersonId !== 'string' && ev.senderRole !== 'team' && ev.senderRole !== 'msp' ? { ownerConfirmed: true as const } : {}),
    ...(p.urgent === 'stop' || p.urgent === 'pause' ? { urgent: p.urgent } : {}),
    ...(p.stopScope === 'conversation' || ev.senderRole === 'team' ? { stopScope: 'conversation' as const } : {}),
  };
}
