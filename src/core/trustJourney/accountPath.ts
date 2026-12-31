/**
 * The account path (trust-journey decision 5): pure rules for approval codes, the server-written
 * request card and acceptance statement, and whether one platform receipt approves one request.
 *
 * Nothing here talks to a platform or a store. The holder service feeds it verified receipts and
 * records; this module only decides. Every decision is deterministic over structured data.
 */
import crypto from 'node:crypto';

// ── Codes ─────────────────────────────────────────────────────────────

/** Crockford-style base32 without I, L, O, U, so a code read aloud or typed is unambiguous. */
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export const CODE_LENGTH = 6;

export function newApprovalCode(isTaken: (code: string) => boolean, rand: (n: number) => Buffer = crypto.randomBytes): string {
  for (let attempt = 0; attempt < 64; attempt++) {
    const bytes = rand(CODE_LENGTH);
    let code = '';
    for (let i = 0; i < CODE_LENGTH; i++) code += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
    if (!isTaken(code)) return code;
  }
  throw new Error('could not allocate a unique approval code');
}

/** Normalizes a typed code: case-insensitive, and the look-alike letters map to their digits. */
export function normalizeCode(raw: string): string {
  return raw.toUpperCase().replace(/O/g, '0').replace(/[IL]/g, '1');
}

/**
 * The yes is the displayed command, never a reading of words (spec section 2): the whole reply,
 * trimmed, must be `approve <code>`. Returns the normalized code, or null for any other reply.
 */
export function parseApproveCommand(text: string): string | null {
  const m = /^\s*approve\s+([0-9A-Za-z]{6})\s*$/i.exec(text ?? '');
  return m ? normalizeCode(m[1]) : null;
}

/** The default of `trustJourney.telegramApproveTap`: the one place the runtime read and the config migration take it from. */
export const TELEGRAM_APPROVE_TAP_DEFAULT = true;

/** The two buttons of a card: `tj:a:<code>` is a yes, `tj:n:<code>` is a no. The code names the request; nobody reads it. */
export const APPROVE_TAP_PREFIX = 'tj:a:';
export const NOT_NOW_TAP_PREFIX = 'tj:n:';
/** The one button of a declined card: it approves nothing, it only puts the same request before the owner once more. */
export const AGAIN_TAP_PREFIX = 'tj:r:';
export function parseCardTap(data: string): { yes: boolean; code: string } | null {
  const m = /^tj:([an]):([0-9A-Za-z]{6})$/.exec(data ?? '');
  return m ? { yes: m[1] === 'a', code: normalizeCode(m[2]) } : null;
}

/** The first consent's two buttons: `tj:g:<y|n>:<hash of the exact words shown>`. */
export const CONSENT_TAP_PREFIX = 'tj:g:';

// ── Server-written text ───────────────────────────────────────────────

export const DISCLOSURE = 'approved from your account, which your agent can also use; this does not prove who approved';

export type AdapterKind = 'telegram' | 'slack';
/** Where a request was sent: a chat adapter's card, or (no chat) the paired devices that accepted (app-trust-approval §B). */
export type RequestAdapter = AdapterKind | 'device';

/** What a device approval says it is, wherever it is shown or exported (app-trust-approval §B, Recording). */
export function deviceApprovalDisclosure(deviceName: string | null): string {
  return `Approved on ${deviceName ? deviceName : 'a paired device'}. The list of paired devices is kept on the agent's own computer, so this is not independently verified.`;
}

/** What the card and the agent say when a consumption has no outcome record (app-trust-approval §B). */
export const UNKNOWN_OUTCOME_TEXT = 'Your approval was recorded, but Instar can\'t confirm the change took effect. Check the setting, and ask again if it isn\'t there.';

/** What the agent tells the person when nothing can approve yet (app-trust-approval, What the person sees). */
export const SET_UP_APPROVALS_TEXT = 'Turn on approvals in the Instar app (open “Approvals” under Permissions on iPhone or in the agent\'s window on a Mac with Touch ID), then I\'ll ask again. Older versions call it “Changes to approve”.';

export function acceptanceStatement(p: { adapter: AdapterKind; accountId: string; installationId: string }): string {
  const service = p.adapter === 'telegram' ? 'Telegram' : 'Slack';
  return `I accept that my replies from ${service} account ${p.accountId} count as my approval for Instar installation ${p.installationId}, even though my agent can also use this account. I can withdraw this at any time.`;
}

/** Whitespace-insensitive exact match: the person sends the statement back unchanged. */
export function isAcceptanceReply(reply: string, statement: string): boolean {
  const norm = (s: string) => (s ?? '').replace(/\s+/g, ' ').trim();
  return norm(reply) === norm(statement);
}

export interface ChangeSummary {
  /** One plain sentence per effect, written by the server from structured data. */
  lines: string[];
}

/**
 * The first consent with buttons: the same meaning as `acceptanceStatement`, in words a person reads once. Its hash is in
 * the buttons and covers the account and the installation, so a tap agrees to exactly this text for exactly this agent.
 */
export function consentCard(p: { who: string; accountId: string; installationId: string }): { text: string; hash: string } {
  const text = [
    `${p.who} would like to ask you for approvals here in Telegram.`,
    '',
    `If you agree, a tap on Approve from your Telegram account counts as your yes. ${p.who} may be able to use this account too, so this is less secure than Face ID on your phone.`,
    '',
    'You can take this back at any time by saying so.',
  ].join('\n');
  return { text, hash: crypto.createHash('sha256').update(JSON.stringify([text, p.accountId, p.installationId])).digest('hex').slice(0, 16) };
}
export function parseConsentTap(data: string): { yes: boolean; hash: string } | null {
  const m = /^tj:g:([yn]):([0-9a-f]{16})$/.exec(data ?? '');
  return m ? { yes: m[1] === 'y', hash: m[2]! } : null;
}

/** The typed card: Slack, and Telegram while its buttons are switched off. */
export function renderRequestCard(p: { summary: ChangeSummary; code: string; expiresAt: string; record?: string }): string {
  const expires = new Date(p.expiresAt);
  const day = expires.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });
  return [
    'Your agent is asking to change what it may do without asking you:',
    ...p.summary.lines.filter(Boolean).map((l) => `• ${l}`),
    ...(p.record ? ['', p.record] : []),
    '',
    `To approve, reply to this message with: approve ${p.code}`,
    `Any other reply approves nothing. This request expires ${day}.`,
    `An approval here is ${DISCLOSURE}.`,
  ].join('\n');
}

// ── Does this receipt approve this request? ───────────────────────────

/** A platform receipt, written only by the adapter's own inbound path on the receiving machine. */
export interface Receipt {
  receiptId: string;
  adapter: AdapterKind;
  /** The sender's platform id (Telegram user id, Slack user id). */
  senderId: string;
  /** Telegram: the private chat id; Slack: the DM channel id. */
  chatId: string;
  /** Telegram chat type, or Slack channel type ('im' for a DM). */
  chatType: string;
  messageId: string;
  replyToMessageId?: string;
  text: string;
  senderIsBot: boolean;
  forwarded: boolean;
  /** Telegram update_id, or Slack `${channel}:${ts}`: the single-use key. */
  uniqueKey: string;
  receivedAt: string;
  /** The machine that wrote the receipt (from the journal envelope origin, never a header). */
  receivedBy: string;
  /**
   * Set only on a receipt no person typed (decision 16, Truthful Provenance): the test agent's canary records
   * its scripted fixture approval with this origin, so it is never attributed to the owner or the demo owner.
   */
  scriptedBy?: 'pr-description-canary-fixture';
  /** A tap on a card's button: `text` is the button data, `messageId` the tapped card, `uniqueKey` `tg-callback:<callback query id>`. */
  kind?: 'tap';
  /** A tap's topic in the forum group. */
  topicId?: string;
}

export interface RequestRecord {
  requestId: string;
  code: string;
  proposalHash: string;
  principal: string;
  adapter: RequestAdapter;
  /** The person's platform id for that adapter, from unwritable config (empty for `device`). */
  approverPlatformId: string;
  /** The message id of the card the server sent into the person's direct chat. */
  cardMessageId: string;
  cardChatId: string;
  /** The topic of a card with buttons in the agent's own conversation; absent in the private chat. */
  cardTopicId?: string;
  /** The card has buttons, so taps answer it and typed replies do not. */
  cardButtons?: boolean;
  /** The neutral line in the work conversation, while the card itself stands in the private chat. */
  noticeTopicId?: string;
  noticeMessageId?: string;
  /** Binds this request to the reason, title and words it was shown with; the change itself has `proposalHash`. */
  cardHash?: string;
  /** The conversation the card belongs to: a place, never a permission. */
  cardConversation?: string;
  /** Fixed by the first record: the agent's own sentence why, and the title the server read for the change it names. */
  cardReason?: string;
  /** The agent's words for an action this program has none for. */
  cardAct?: import('./requestCard.js').StatedAction;
  cardTitle?: string;
  expiresAt: string;
  /** `declined`: the owner said "Not now". `withdrawn`: the agent took it back. */
  status: 'open' | 'consumed' | 'expired' | 'superseded' | 'withdrawn' | 'declined';
  /** When the owner declined it. */
  declinedAt?: string;
  /** The declined request that the owner's own tap on "Ask me again" opened once more as this one, on the same card. */
  againOf?: string;
}

export interface AcceptanceRecord {
  acceptanceId: string;
  principal: string;
  adapter: AdapterKind;
  accountId: string;
  acceptedAt: string;
  withdrawnAt?: string;
}

export type ReceiptVerdict =
  | { ok: true }
  | { ok: false; reason: string };

/**
 * Whether one receipt approves one request (decision 5, "What counts" and "Ingress"). The caller
 * has already established that the receipt came from the adapter's own platform path.
 */
export function receiptApproves(r: Receipt, req: RequestRecord, acceptance: AcceptanceRecord | null, now: Date, consumedKeys: (k: string) => boolean): ReceiptVerdict {
  if (req.status !== 'open') return { ok: false, reason: `request-${req.status}` };
  if (new Date(req.expiresAt).getTime() <= now.getTime()) return { ok: false, reason: 'request-expired' };
  if (r.adapter !== req.adapter) return { ok: false, reason: 'wrong-adapter' };
  if (r.senderIsBot) return { ok: false, reason: 'sender-is-bot' };
  if (r.forwarded) return { ok: false, reason: 'forwarded-message' };
  if (r.senderId !== req.approverPlatformId) return { ok: false, reason: 'not-the-approver' };
  if (r.adapter === 'telegram') {
    // A Telegram private chat's id equals the person's user id; a topic or group never counts.
    if (r.chatType !== 'private' || r.chatId !== r.senderId) return { ok: false, reason: 'not-a-direct-chat' };
  } else if (r.chatType !== 'im') {
    return { ok: false, reason: 'not-a-direct-chat' };
  }
  if (r.chatId !== req.cardChatId) return { ok: false, reason: 'different-chat' };
  if (!r.replyToMessageId || r.replyToMessageId !== req.cardMessageId) return { ok: false, reason: 'not-a-reply-to-the-card' };
  if (consumedKeys(r.uniqueKey)) return { ok: false, reason: 'receipt-already-used' };
  const code = parseApproveCommand(r.text);
  if (!code) return { ok: false, reason: 'not-the-approve-command' };
  if (code !== normalizeCode(req.code)) return { ok: false, reason: 'wrong-code' };
  return acceptanceCurrent(req, acceptance) ? { ok: true } : { ok: false, reason: 'no-current-acceptance' };
}

function acceptanceCurrent(req: RequestRecord, a: AcceptanceRecord | null): boolean {
  return !!a && !a.withdrawnAt && a.principal === req.principal && a.adapter === req.adapter && a.accountId === req.approverPlatformId;
}

/**
 * Whether one tap answers one request: the typed reply's own terms, never more. The caller has already established that
 * the tap came from Telegram itself (the server's own poll, or a forward the lifeline proved). A yes also needs the
 * owner's current acceptance; a no only ends the request, so it needs none.
 */
export function tapAnswers(t: Receipt, req: RequestRecord, acceptance: AcceptanceRecord | null, now: Date, usedKeys: (k: string) => boolean): ReceiptVerdict {
  if (t.kind !== 'tap' || t.adapter !== 'telegram' || req.adapter !== 'telegram') return { ok: false, reason: 'wrong-adapter' };
  if (t.senderIsBot || t.forwarded || t.senderId !== req.approverPlatformId) return { ok: false, reason: 'not-the-approver' };
  if (req.status !== 'open') return { ok: false, reason: `request-${req.status}` };
  if (new Date(req.expiresAt).getTime() <= now.getTime()) return { ok: false, reason: 'request-expired' };
  if (!t.chatId || t.chatId !== req.cardChatId) return { ok: false, reason: 'different-chat' };
  // Only a card sent with buttons carries one of these (also when the configured chat is itself a private one).
  if (!req.cardTopicId && !req.cardButtons) return { ok: false, reason: 'card-without-button' };
  if (t.chatType === 'private') {
    if (t.chatId !== t.senderId) return { ok: false, reason: 'not-a-direct-chat' };
  } else if (t.chatType !== 'supergroup' && t.chatType !== 'group') {
    return { ok: false, reason: 'unknown-chat-type' };
  } else if (!req.cardTopicId || t.topicId !== req.cardTopicId) {
    return { ok: false, reason: 'different-topic' };
  }
  if (!t.messageId || t.messageId !== req.cardMessageId) return { ok: false, reason: 'not-the-card' };
  if (usedKeys(t.uniqueKey)) return { ok: false, reason: 'receipt-already-used' };
  const tap = parseCardTap(t.text);
  if (!tap || tap.code !== normalizeCode(req.code)) return { ok: false, reason: 'wrong-code' };
  return !tap.yes || acceptanceCurrent(req, acceptance) ? { ok: true } : { ok: false, reason: 'no-current-acceptance' };
}
