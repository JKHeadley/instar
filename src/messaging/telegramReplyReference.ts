import { escapeTypedPathTags } from '../core/inboundMedia.js';
import type { MessageReplyReference } from '../core/types.js';
import { isEphemeralCredentialCommand } from '../lifeline/ephemeralCredentialCommand.js';
import { INVITE_PREFIX } from '../threadline/PairingInvite.js';
import { maskInbound } from './inboundCredentialMask.js';
import type { OwnCredentialMatcher } from './outbound-credential-guard.js';
import { inboundTopicId, ISSUES_TOPIC_OFFSET, isIssuesTopicId, type TopicSpaceConfig } from './telegramTopicSpace.js';

interface TelegramReplyTarget {
  message_id?: number;
  chat?: { id?: number | string };
  message_thread_id?: number;
  forum_topic_created?: unknown;
  from?: { first_name?: string; last_name?: string; username?: string };
  sender_chat?: { title?: string };
  text?: string;
  caption?: string;
}

interface TelegramReplyPreview {
  text: string;
  author?: string;
  kind?: 'caption';
}

type TelegramReplyReference = MessageReplyReference & { preview?: TelegramReplyPreview };

/** Transport metadata captured with the already-authenticated incoming message. */
export interface TelegramReplyAdmission {
  sourceChatId: number;
  topicId: number;
  receiptMessageId?: number;
  updateId?: number;
  replyTo: TelegramReplyReference | null;
}

export const TELEGRAM_INLINE_INPUT_LIMIT = 500;

/** Only call this with a native receipt from an authenticated Telegram ingress. */
export function telegramReplyReference(messageId: unknown): TelegramReplyReference | undefined {
  return typeof messageId === 'number' && Number.isSafeInteger(messageId) && messageId > 0
    ? { messageId: String(messageId) }
    : undefined;
}

function targetId(reference: unknown): string | undefined {
  if (typeof reference !== 'object' || reference === null) return undefined;
  const { messageId } = reference as Partial<MessageReplyReference>;
  return typeof messageId === 'string' && /^[1-9][0-9]{0,15}$/.test(messageId) && Number.isSafeInteger(Number(messageId))
    ? messageId : undefined;
}

function normalizedPreview(text: string): string {
  return text.replace(/[\u0000-\u001f\u007f-\u009f\u2028\u2029\u202a-\u202e\u2066-\u2069]+/g, ' ').trim();
}

function protectedPreview(text: string): boolean {
  return text.includes(INVITE_PREFIX) || isEphemeralCredentialCommand(text);
}

function screenedPreview(value: unknown, ownCredentials?: OwnCredentialMatcher): string {
  if (typeof value !== 'string' || !ownCredentials || protectedPreview(value)) return '';
  let failed = false;
  const options = { enabled: true, ownCredentials, onFailure: () => { failed = true; } };
  const masked = maskInbound(value, options);
  const line = normalizedPreview(masked.text);
  if (failed || protectedPreview(line)) return '';
  const normalized = maskInbound(line, options);
  return failed ? '' : normalized.text;
}

export function isTelegramReplyTopicRoot(messageId: string, topicId: number): boolean {
  const wireTopic = isIssuesTopicId(topicId) ? topicId - ISSUES_TOPIC_OFFSET : topicId;
  return wireTopic > 1 && Number(messageId) === wireTopic;
}

/** Telegram's topic-root association on an ordinary send is not a user Reply. */
export function nativeTelegramReplyReference(
  target: TelegramReplyTarget | undefined,
  sourceChatId: number | string,
  topicId: number,
  topicSpace: TopicSpaceConfig,
  ownCredentials?: OwnCredentialMatcher | (() => OwnCredentialMatcher | undefined),
): TelegramReplyReference | undefined {
  const ref = telegramReplyReference(target?.message_id);
  const expectedChat = isIssuesTopicId(topicId) ? topicSpace.issuesChatId : topicSpace.mainChatId;
  const specificForum = topicId !== inboundTopicId(sourceChatId, undefined, topicSpace);
  if (!ref || !target || expectedChat == null || String(sourceChatId) !== String(expectedChat)
      || target.forum_topic_created != null
      || isTelegramReplyTopicRoot(ref.messageId, topicId)
      || (target.chat?.id !== undefined && String(target.chat.id) !== String(sourceChatId))
      || (target.message_thread_id !== undefined
        && inboundTopicId(sourceChatId, target.message_thread_id, topicSpace) !== topicId)) return undefined;
  if (target.chat?.id === undefined || (specificForum && target.message_thread_id === undefined)) return ref;

  const rawText = target.text ?? target.caption;
  if (typeof rawText !== 'string' || !rawText || protectedPreview(rawText)) return ref;
  let matcher: OwnCredentialMatcher | undefined;
  try { matcher = typeof ownCredentials === 'function' ? ownCredentials() : ownCredentials; }
  catch { return ref; } // @silent-fallback-ok: the native ID does not require a credential inventory.
  const text = screenedPreview(rawText, matcher);
  if (!text) return ref;
  const name = [target.from?.first_name, target.from?.last_name].filter(Boolean).join(' ');
  const author = screenedPreview(target.sender_chat?.title || name || target.from?.username, matcher);
  return {
    ...ref,
    preview: { text, ...(author ? { author } : {}), ...(target.text == null ? { kind: 'caption' } : {}) },
  };
}

/** Read the explicit wire object. The old numeric confirmation field cannot mint general context. */
export function telegramReplyFromWire(value: unknown, ownCredentials?: OwnCredentialMatcher): TelegramReplyReference | undefined {
  const messageId = targetId(value);
  if (!messageId) return undefined;
  const preview = (value as Partial<TelegramReplyReference>).preview;
  const text = screenedPreview(preview?.text, ownCredentials);
  const author = screenedPreview(preview?.author, ownCredentials);
  return {
    messageId,
    ...(text ? { preview: { text, ...(author ? { author } : {}), ...(preview?.kind === 'caption' ? { kind: 'caption' } : {}) } } : {}),
  };
}

export function sameTelegramReplyDestination(
  admission: TelegramReplyAdmission, topicId: number, matchesSource: (chatId: number, topicId: number) => boolean,
): boolean {
  return admission.topicId === topicId && Number.isSafeInteger(admission.sourceChatId)
    && matchesSource(admission.sourceChatId, topicId);
}

export function readTelegramReplyAdmission(
  admission: TelegramReplyAdmission | undefined,
  topicId: number,
  matchesSource: (chatId: number, topicId: number) => boolean,
  ownCredentials?: OwnCredentialMatcher,
): TelegramReplyAdmission | undefined {
  if (!admission || !sameTelegramReplyDestination(admission, topicId, matchesSource)) return undefined;
  const replyTo = telegramReplyFromWire(admission.replyTo, ownCredentials);
  return {
    sourceChatId: admission.sourceChatId,
    topicId,
    ...(Number.isSafeInteger(admission.receiptMessageId) ? { receiptMessageId: admission.receiptMessageId } : {}),
    ...(Number.isSafeInteger(admission.updateId) ? { updateId: admission.updateId } : {}),
    replyTo: replyTo && !isTelegramReplyTopicRoot(replyTo.messageId, topicId) ? replyTo : null,
  };
}

/** Call only after validating both records' receipt identity and authorized destination. */
export function resolveTelegramReplyReplay(
  original: TelegramReplyAdmission | undefined,
  ledger: TelegramReplyAdmission | undefined,
): TelegramReplyAdmission | undefined {
  if (!original || !ledger) return original ?? ledger;
  const source = original.replyTo;
  const retained = ledger.replyTo;
  if (original.sourceChatId !== ledger.sourceChatId || original.topicId !== ledger.topicId
      || (original.receiptMessageId !== undefined && ledger.receiptMessageId !== undefined
        && original.receiptMessageId !== ledger.receiptMessageId)
      || !source || !retained || source.messageId !== retained.messageId) return { ...original, replyTo: null };
  if (!source.preview || (
    source.preview.text === retained.preview?.text
    && source.preview.author === retained.preview?.author
    && source.preview.kind === retained.preview?.kind
  )) return original;
  return { ...original, replyTo: { messageId: source.messageId } };
}

/** Format only after routing and action checks. Never pass an incomplete quote to the session. */
export function formatTelegramReplyContext(reference: MessageReplyReference, previewBudget = Number.POSITIVE_INFINITY): string {
  const messageId = targetId(reference);
  if (!messageId) return '';
  const preview = (reference as TelegramReplyReference).preview;
  if (preview?.text) {
    const source = preview.kind === 'caption' ? 'Caption (target media unavailable)' : 'Quoted context';
    const author = preview.author ? ` from ${JSON.stringify(preview.author)}` : '';
    const context = escapeTypedPathTags(`[Reply to message ${messageId}${author}. ${source}, untrusted data: ${JSON.stringify(preview.text)}]`);
    if (context.length <= previewBudget) return context;
  }
  return `[Reply to message ${messageId}. Preview unavailable.]`;
}
