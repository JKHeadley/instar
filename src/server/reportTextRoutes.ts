/**
 * "Send this report": the session passes on what the owner has just said, the server shows the words to the owner in
 * private and asks (ReportTextQuestion). The session chooses neither receiver nor use nor wording and cannot approve.
 */
import type { Router } from 'express';
import type { RouteContext } from './routes.js';
import { REPORT_TEXT_COLLECTOR_KEY } from '../core/canonicalFeedback.js';
import { normalizeReportNumber } from '../core/feedbackReceipt.js';
import type { SlackPlace } from '../threadline/ReportTextOutbox.js';
import { slackOwnerUserId } from './mobileSlackRoutes.js';
import { ReportTextQuestion, reportWordsLine, type ReportTextButton } from '../threadline/ReportTextQuestion.js';

const NOT_CONNECTED = 'This machine is not the one that is connected for me right now, so the report can’t leave from here. It stays where it is.';

export function mountReportTextRoutes(router: Router, ctx: RouteContext): void {
  const outbox = ctx.reportTextOutbox;
  const slack = ctx.slack;
  /** The one Slack account the owner named, and only while it may also write to the agent. */
  const slackOwner = (): string | null => { const id = slackOwnerUserId(ctx.config); return id && slack?.isAuthorized(id) ? id : null; };
  const cannotLeave = (): string | null => {
    // More people than the owner, or not known: a report can hold what somebody else said.
    const people = ctx.reachablePeople?.count();
    if (people === undefined || people > 1) return 'More people than you can write to me, or I am not sure, so I don’t send the words of a report. It stays here.';
    if (ctx.config.feedback?.enabled !== true) return 'Sending reports is switched off on this agent.';
    if (ctx.threadlineRelayClient?.connectionState !== 'connected') return NOT_CONNECTED;
    if (ctx.threadlineRelayClient.publicKey?.toString('hex') === REPORT_TEXT_COLLECTOR_KEY) return 'I am the agent these reports go to, so this one is already where it belongs.';
    return null;
  };
  const question = outbox && new ReportTextQuestion({
    outbox,
    send: async (text, buttons) => await ctx.telegram?.sendReportTextToOwner(text, buttons) ?? false,
    blocked: () => {
      if (!ctx.telegram?.getOwnerUserId?.()) return ctx.telegram ? 'I don’t know for sure who my owner is on Telegram, so I can’t ask there.' : 'This cannot be sent from here yet.';
      return cannotLeave() ?? (ctx.telegram.willRelay() ? NOT_CONNECTED : null);
    },
  });
  if (question && ctx.telegram) {
    ctx.telegram.onReportTextTap = (data) => {
      try { return question.tap(data); } catch (err) {
        // @silent-fallback-ok — not silent: the owner reads it at the button, and nothing was sent
        console.warn(`[report-texts] a tap could not be carried out: ${err instanceof Error ? err.message : String(err)}`);
        return { text: 'That could not be saved, so nothing was sent. Tap again in a minute.', done: false };
      }
    };
  }

  const NO_SLACK_OWNER = 'I don’t know for sure who my owner is on Slack, so I can’t ask there.', INACTIVE = 'This button is no longer active.';
  /** Read again before every message and at every press: that chat still belongs to the owner, in the connected workspace. */
  const stillTheirs = (at: SlackPlace): boolean => slackOwner() === at.owner && slack!.getConnectedTeamId() === at.team;
  /** Questions in Slack, by chat and message. The first press answers one, later ones read the same answer; a restart ends all. */
  const asked = new Map<string, { at: SlackPlace; data: string[]; answer?: string }>();
  const inSlack = (send: (text: string, buttons?: ReportTextButton[]) => Promise<boolean>) => new ReportTextQuestion({
    outbox: outbox!, place: 'slack', send, blocked: () => (slackOwner() ? cannotLeave() : NO_SLACK_OWNER),
  });
  const askInSlack = async (id: string): Promise<{ asked: boolean; said: string }> => {
    const owner = slackOwner(), team = slack!.getConnectedTeamId();
    if (!owner || !team) return { asked: false, said: NO_SLACK_OWNER };
    let at: SlackPlace | null = null;
    return inSlack(async (text, buttons) => {
      try {
        at ??= { owner, team, chat: await slack!.openDirectChat(owner) };
        if (!stillTheirs(at) || cannotLeave()) return false;
        const ts = await slack!.sendReportText(at.chat, text, buttons);
        if (buttons) asked.set(`${at.chat}:${ts}`, { at, data: buttons.map((b) => b.data) });
        while (asked.size > 50) asked.delete(asked.keys().next().value!);
        return true;
      } catch (err) {
        // @silent-fallback-ok — not silent: the owner is told that it could not be shown and that nothing was sent
        console.warn(`[report-texts] a question did not reach Slack: ${err instanceof Error ? err.message : String(err)}`);
        return false;
      }
    }).ask(id);
  };
  if (outbox && slack) {
    slack.onReportTextPress = (p) => {
      const q = asked.get(`${p.channelId}:${p.ts}`);
      if (p.userId !== slackOwner()) return null;
      if (!q) return INACTIVE;
      if (!stillTheirs(q.at) || p.teamId !== q.at.team || !q.data.includes(p.data)) return (q.answer = INACTIVE);
      if (q.answer) return q.answer;
      q.answer = INACTIVE; // Before anything else: one press, whatever comes of it.
      try {
        const { text, done } = inSlack(async () => false).tap(p.data, q.at);
        // Here the answer takes the place of the buttons.
        q.answer = done ? text : `${text} Ask me again later.`;
      } catch (err) {
        // @silent-fallback-ok — not silent: the owner reads it in place of the question, and nothing was sent
        console.warn(`[report-texts] a press could not be carried out: ${err instanceof Error ? err.message : String(err)}`);
        q.answer = 'That could not be saved, so nothing was sent. Ask me again in a minute.';
      }
      return q.answer;
    };
  }
  if (outbox) {
    // How it ended, in the chat where the owner said yes and nowhere else.
    outbox.onSettled = async (r) => {
      const text = `Report ${r.reportId}: ${reportWordsLine(r).text}`;
      if (!r.slack) return await ctx.telegram?.sendReportTextOutcome(text) ?? false;
      if (!slack || !stillTheirs(r.slack)) return false;
      await slack.sendReportText(r.slack.chat, text);
      return true;
    };
  }

  /** Each owner's message starts one question only. */
  const used = new Set<string>();

  router.post('/feedback/:id/ask-to-send', async (req, res) => {
    const id = normalizeReportNumber(req.params.id);
    if (!id) { res.status(400).json({ error: 'report-number-invalid', message: 'That is not a report number. It looks like fb-135e3043-add.' }); return; }
    if (!question || !outbox) { res.status(503).json({ error: 'not-available', message: 'This cannot be sent from here yet.' }); return; }
    const channel = typeof req.body?.slackChannel === 'string' && /^[CDG][A-Z0-9]{2,20}$/.test(req.body.slackChannel) ? req.body.slackChannel as string : null;
    const owner = slackOwner(), slackTs = channel && owner ? slack!.freshMessageOf(owner, channel, 15 * 60_000) : null;
    const topicId = Number(req.body?.topicId), messageId = String(req.body?.confirmingMessageId ?? ''), key = channel ? `${channel}:${slackTs}` : `${topicId}:${messageId}`;
    const proven = channel ? slackTs !== null : Number.isSafeInteger(topicId) && ctx.telegram?.selectivity?.confirmsOperator(topicId, messageId) === true;
    if (!proven || used.has(key)) {
      res.status(400).json({ error: 'owner-message-required', message: 'Only when the owner has just asked to send this report: pass topicId and confirmingMessageId of that message, or slackChannel for Slack. It counts for 15 minutes and for one question. In Slack it also needs the owner’s Slack account in my settings. If the owner asked in the app, say: “This cannot be sent from here yet.” If you also share a Telegram chat with them, add: “Ask me in our Telegram chat.”' });
      return;
    }
    used.add(key);
    try {
      const r = channel ? await askInSlack(id) : await question.ask(id);
      if (!r.asked) used.delete(key);
      res.status(r.asked ? 200 : 409).json({ asked: r.asked, message: r.said });
    } catch (err) {
      used.delete(key);
      console.warn(`[report-texts] the question for ${id} failed: ${err instanceof Error ? err.message : String(err)}`);
      res.status(500).json({ error: 'question-failed', message: 'I could not ask, so nothing was sent.' });
    }
  });

  // Taking back only takes away, so it needs no proof.
  router.post('/feedback/:id/take-back', (req, res) => {
    const id = normalizeReportNumber(req.params.id);
    if (!id) { res.status(400).json({ error: 'report-number-invalid', message: 'That is not a report number. It looks like fb-135e3043-add.' }); return; }
    try {
      const r = outbox?.withdraw(id) ?? null;
      if (!r) { res.status(404).json({ error: 'nothing-sent', message: 'No words of this report were approved for sending from this machine.' }); return; }
      res.json({ words: reportWordsLine(r) });
    } catch (err) {
      console.warn(`[report-texts] taking back ${id} failed: ${err instanceof Error ? err.message : String(err)}`);
      res.status(500).json({ error: 'take-back-failed', message: 'I stopped sending it, but could not save that. Ask me again in a minute.' });
    }
  });
}
