/**
 * Connects ConversationStopElsewhere to the running server: which session belongs to a conversation, how it
 * is ended, how the command travels, and how the person gets the reply. The decisions are in that module.
 *
 * Governed by: Cross-Machine Coherence — One Agent, Robust Under Degraded Conditions
 * Spec: docs/specs/emergency-stop-model-intent.md
 */
import { ConversationStopElsewhere, stopConversationHere, type ConversationStopAnswer, type ConversationStopCommand } from '../core/ConversationStopElsewhere.js';
import type { MeshRpcClient } from '../core/MeshRpcClient.js';
import type { SessionManager } from '../core/SessionManager.js';
import { notificationStamper, withNotificationEnvelope } from '../messaging/notificationStampers.js';
import { requireTelegramDelivery } from '../messaging/NotificationSelectivityGate.js';
import type { TelegramAdapter } from '../messaging/TelegramAdapter.js';

// Not `command-response`: that passes once per message and only for 15 minutes, and the other machine's
// word may come after "I could not confirm the stop".
const stopAnswer = notificationStamper('src/server/conversationStopWiring.ts');

/** As many entries of a conversation as the adapter keeps at hand; more would read the whole log. */
const ENTRIES = 1000;

/** The handler on the machine that runs the conversation. */
export function conversationStopHandler(d: {
  stateDir: string;
  self: () => string | null;
  leaseHolder: () => string | null;
  ownerOf: (topicId: number) => string | null;
  telegram: () => TelegramAdapter | null | undefined;
  sessions: Pick<SessionManager, 'listRunningSessions' | 'checkSessionWorkState' | 'sendKey' | 'commandsAfterStop'>;
  recordStop: (topicId: number) => void;
  stopAutonomous: (topicId: number) => void;
  wasKilled: (sessionId: string) => boolean;
}): (cmd: ConversationStopCommand, sender: string) => Promise<ConversationStopAnswer> {
  return (cmd, sender) => stopConversationHere(cmd, sender, {
    stateDir: d.stateDir, self: d.self, leaseHolder: d.leaseHolder, ownerOf: d.ownerOf, wasKilled: d.wasKilled,
    verifiedOwner: () => d.telegram()?.getVerifiedOwner(),
    ownChat: (chatId, topicId) => d.telegram()?.matchesStopSource(chatId, topicId) === true,
    sessionFor: (topicId) => {
      const bound = d.telegram()?.getSessionForTopic(topicId);
      // A name can be used again: a session that says it belongs to another conversation is never this one's.
      const live = d.sessions.listRunningSessions().filter((s) => s.telegramTopicId === undefined || s.telegramTopicId === topicId);
      const s = live.find((x) => x.tmuxSession === bound) ?? live.find((x) => x.telegramTopicId === topicId);
      return s ? { name: s.tmuxSession, id: s.id, startedAt: Date.parse(s.startedAt) } : null;
    },
    endSession: (name, id) => d.telegram()?.onSentinelKillSession?.(name, id) === true,
    clearWork: (topicId) => {
      let clean = true;
      for (const step of [() => d.recordStop(topicId), () => d.stopAutonomous(topicId),
        () => { if (d.telegram()?.onSentinelStopCustody?.(topicId) !== true) clean = false; }]) {
        try { step(); } catch (err) {
          // @silent-fallback-ok — logged; the other steps still run, and the person reads that queued work is unconfirmed
          clean = false;
          console.error(`[conversation-stop] a step failed: ${err instanceof Error ? err.message : String(err)}`);
        }
      }
      return clean;
    },
    commandsAfterStop: (id) => d.sessions.commandsAfterStop(id),
    isWorking: async (name) => await d.sessions.checkSessionWorkState(name, { residentHelpersIdle: true, ownBackgroundIdle: true }) === 'working',
    pressEscape: (name) => { d.sessions.sendKey(name, 'Escape'); },
  });
}

/** Gives the adapter its way to the other machines, and goes on with stops that still wait for an answer. */
export function connectConversationStop(telegram: TelegramAdapter, d: {
  stateDir: string;
  self: () => string | null;
  ownerOf: (topicId: number) => string | null;
  machineName: (machineId: string) => string;
  peerUrl: (machineId: string) => string | null | undefined;
  client: Pick<MeshRpcClient, 'send'>;
}): void {
  telegram.stopElsewhere = new ConversationStopElsewhere({
    stateDir: d.stateDir, self: d.self, ownerOf: d.ownerOf, machineName: d.machineName,
    send: async (machineId, cmd, timeoutMs) => {
      const url = d.peerUrl(machineId);
      if (!url) return { answer: null, left: false };
      try {
        const r = await d.client.send({ machineId, url }, cmd, 0, { timeoutMs });
        if (r.ok) return { answer: r.result as ConversationStopAnswer };
        // An older version refuses an unknown command; asking again changes nothing.
        return { answer: null, left: r.status >= 500 && r.reason !== 'no-handler', final: r.reason === 'claim-unauthorized' || r.reason === 'no-handler' };
      } catch { return { answer: null, left: true }; } // @silent-fallback-ok — no answer: the person reads that the stop is not confirmed
    },
    reply: (topicId, messageId, text) => withNotificationEnvelope(stopAnswer(String(messageId)),
      // Only written to the quiet list is not told: it fails like any other send.
      async () => requireTelegramDelivery(await telegram.sendToTopic(topicId, text))),
    wroteSince: (topicId, messageId) => {
      try {
        const rows = telegram.getTopicHistory(topicId, ENTRIES);
        // So much has been said since that the stop itself is out of sight: a message of the person may be too.
        if (rows.length === ENTRIES && rows.every((m) => m.messageId > messageId)) return true;
        return rows.some((m) => m.fromUser && m.messageId > messageId);
      } catch { return true; } // @silent-fallback-ok — unreadable: only the result is asked for
    },
  });
  telegram.stopElsewhere.resume();
}
