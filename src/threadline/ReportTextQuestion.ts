/**
 * The owner's yes to ONE report's words: shows exactly what would leave, in the owner's private chat with the agent,
 * and takes the tap. The button carries the report's number and a mark over title, words, use, kind and version, so a
 * report that changed since refuses by itself and nothing about a question has to be stored.
 *
 * Asked only for a report the owner has just asked to send; the route has checked that message. It approves nothing
 * itself: a proven tap of the owner goes to `ReportTextOutbox.approve`, which compares once more.
 */
import type { ReportTextOffer, ReportTextOutbox, ReportTextRecord, SlackPlace } from './ReportTextOutbox.js';

/** What the owner approves together with the words. It has to stay true as long as a text is kept (90 days). */
export const REPORT_TEXT_USE = "Your report goes to Echo, the AI agent that builds Instar, and to the people Echo works with. Echo sorts it, prepares a fix and has that fix reviewed. For this it uses AI models from outside companies, such as Anthropic and OpenAI, and they receive your report too. The fix, a change to Instar's code, can be public. The words of your report are not published.";
export const REPORT_TEXT_TAP_PREFIX = 'rt:';
/** Telegram takes 4,096 characters a message, Slack 3,000 in one plain text. */
const MESSAGE_CHARS = { telegram: 3_900, slack: 2_800 };
const TAP = /^rt:([yn]):(fb-[a-f0-9]{8}-[a-f0-9]{3}):([0-9a-f]{32})$/;

export interface ReportTextButton { text: string; data: string }
export interface ReportTextQuestionDeps {
  outbox: ReportTextOutbox;
  /** One sentence when this machine cannot send or ask now, else null. Looked at again at the tap. */
  blocked: () => string | null;
  now?: () => number;
  /** Absent: Telegram. */
  place?: 'slack';
  /** Into the owner's private chat. False: it did not arrive. */
  send: (text: string, buttons?: ReportTextButton[]) => Promise<boolean>;
}

const REFUSED = {
  'unknown-report': 'I can’t find a report with this number on this machine.',
  'too-long': 'This report is too long to send.',
  'holds-a-credential': 'This report has something in it that looks like a key or a password, so I don’t send it.',
  'already-approved': 'You already said yes to this report.',
  'no-receiver': 'This cannot be sent from here yet.',
  'other-text': 'The report has changed since I showed it, so nothing was sent. Ask me again to see it as it is now.',
} as const;

/** The pages of one text, each short enough for one message. No character is lost, and no pair is cut in two. */
export function pagesOf(text: string, size = MESSAGE_CHARS.telegram): string[] {
  const pages: string[] = [];
  for (let at = 0; at < text.length;) {
    let end = Math.min(text.length, at + size);
    if (end < text.length && /[\uD800-\uDBFF]/.test(text[end - 1])) end -= 1;
    pages.push(text.slice(at, end));
    at = end;
  }
  return pages;
}

export class ReportTextQuestion {
  constructor(private readonly deps: ReportTextQuestionDeps) {}

  /** Shows the words and asks. `said`: one sentence the session can pass on. */
  async ask(reportId: string): Promise<{ asked: boolean; said: string }> {
    const no = (said: string) => ({ asked: false, said });
    const blocked = this.deps.blocked();
    if (blocked) return no(blocked);
    const offer = this.deps.outbox.preview(reportId, REPORT_TEXT_USE, true);
    if (typeof offer === 'string') return no(REFUSED[offer]);
    // The words first, whole and as they are. The question comes only when every page has arrived.
    // The time stands on every page: a second question soon after must not be dropped as a repetition of the first.
    const at = `${new Date((this.deps.now ?? Date.now)()).toISOString().slice(11, 19)} UTC`;
    const pages = pagesOf(`${offer.report.title}\n\n${offer.report.text}`, MESSAGE_CHARS[this.deps.place ?? 'telegram']);
    for (const [i, page] of pages.entries()) {
      if (!await this.deps.send(`Report ${reportId}, exactly as it would be sent${pages.length > 1 ? `, part ${i + 1} of ${pages.length}` : ''} (${at}):\n\n${page}`)) return no(NOT_REACHED[this.deps.place ?? 'telegram']);
    }
    const asked = await this.deps.send(questionText(reportId, offer, at), [
      { text: 'Send it', data: `${REPORT_TEXT_TAP_PREFIX}y:${reportId}:${offer.mark.slice(0, 32)}` },
      { text: 'Don’t send it', data: `${REPORT_TEXT_TAP_PREFIX}n:${reportId}:${offer.mark.slice(0, 32)}` },
    ]);
    return asked ? { asked: true, said: 'I showed it to you in our private chat. It goes out only if you tap “Send it” there.' } : no(NOT_REACHED[this.deps.place ?? 'telegram']);
  }

  /** One tap that the caller has proven: by the owner, in the owner's private chat. `slack`: that chat, when it is in Slack. `done`: the buttons can go. */
  tap(data: string, slack?: SlackPlace): { text: string; done: boolean } {
    const m = TAP.exec(data);
    if (!m) return { text: 'That button no longer works.', done: true };
    const offer = this.deps.outbox.preview(m[2], REPORT_TEXT_USE, true);
    if (m[1] === 'n') return { text: offer === 'already-approved' ? 'You said yes to this report before. To take it back, just tell me.' : 'Not sent. It stays here.', done: true };
    if (typeof offer === 'string') return { text: REFUSED[offer], done: true };
    const blocked = this.deps.blocked();
    if (blocked) return { text: blocked, done: false };
    if (offer.mark.slice(0, 32) !== m[3]) return { text: REFUSED['other-text'], done: true };
    const r = this.deps.outbox.approve({ reportId: m[2], use: REPORT_TEXT_USE, aiMayRead: true, mark: offer.mark, slack });
    if (typeof r === 'string') return { text: REFUSED[r], done: r !== 'no-receiver' };
    return { text: r.lastTriedAt ? 'Thank you. I have sent it and tell you here when it has arrived.' : 'Thank you. It leaves as soon as it can, and I tell you here when it has arrived.', done: true };
  }
}

const NOT_REACHED = {
  telegram: 'I couldn’t show it to you in our private chat, so nothing was sent. If you have never written to me there, open my name in Telegram and tap “Start”. Then tell me again to send it. If you have, try again in ten minutes.',
  slack: 'I couldn’t show it to you in our private chat in Slack, so nothing was sent. Tell me again to send it in a few minutes.',
};

function questionText(reportId: string, { type, version }: ReportTextOffer, at: string): string {
  return [
    `Send report ${reportId} with exactly these words? (${at})`,
    REPORT_TEXT_USE,
    `The kind of report (${type}) and the Instar version (${version}) go along.`,
    'It is deleted there after 90 days. You can take it back at any time: just tell me. A sealed copy that is still on its way cannot be called back, but it is refused when it arrives later.',
  ].join('\n\n');
}

/** What is true about the words of a report, for its receipt and for the one line when something is settled. */
export function reportWordsLine(r: ReportTextRecord): { state: ReportTextRecord['state']; text: string } {
  const left = !!r.lastTriedAt;
  const text = {
    sending: left ? 'The words were sent. They have not confirmed it yet; I try again for up to seven days.' : 'The words are approved and have not left yet.',
    kept: 'The words have arrived.',
    refused: 'They did not take the words.',
    unconfirmed: left ? 'I couldn’t confirm that the words arrived. They may have been kept.' : 'The words could not be sent within seven days, so nothing left.',
    stopped: left ? 'The report has changed, so I stopped sending it. An earlier copy may have arrived.' : 'The report has changed, so its words were not sent.',
    withdrawing: 'The words are taken back here. They have not confirmed the deletion yet; I keep asking.',
    withdrawn: 'The words are taken back, and the deletion is confirmed.',
  }[r.state];
  return { state: r.state, text };
}
