/**
 * Tells the session that keeps the machines when this machine's own agent relay is out of reach while messages wait
 * (`threadline.peerDarkNotice.relayLetterSession`): one letter when it begins, one line when it is over. Never the owner.
 * Without a named session nothing is sent, as before. A session that is not running is not started for it: the letter
 * waits until it runs.
 */
const KEY = 'relay-notice-letter';

export interface RelayNoticeLetter {
  /** Called on every pass while the relay is out of reach; writes once per incident. */
  down(peers: number, messages: number): Promise<void>;
  /** Called on every pass while the relay is connected; writes only after a letter of `down`. */
  over(): Promise<void>;
}

export function createRelayNoticeLetter(d: {
  /** Read live. */
  session: () => string | null;
  isRunning: (session: string) => boolean;
  send: (session: string, subject: string, body: string) => Promise<{ phase: string }>;
  /** On disk, so a restart in the middle of an incident writes no second letter. */
  store: { get<T>(key: string): T | null; set<T>(key: string, value: T): void; delete(key: string): boolean };
  warn: (line: string) => void;
}): RelayNoticeLetter {
  const tell = async (session: string, subject: string, body: string): Promise<boolean> => {
    if (!d.isRunning(session)) return false;
    try {
      const { phase } = await d.send(session, subject, body);
      // `queued` to a running session is kept and typed by the message router; a copy would arrive twice.
      return phase !== 'failed' && phase !== 'expired' && phase !== 'dead-lettered';
    } catch (err) {
      d.warn(`[relay-notice] the letter was not sent, the next pass tries again: ${err instanceof Error ? err.message : String(err)}`);
      return false;
    }
  };
  const told = () => d.store.get<{ session: string }>(KEY);
  return {
    async down(peers, messages) {
      const session = d.session();
      if (!session || told()) return;
      const waiting = `${messages} message${messages === 1 ? '' : 's'} to ${peers} agent${peers === 1 ? '' : 's'}`;
      if (await tell(session, 'This machine cannot reach the agent relay',
        `The connection to the agent relay is down on this machine and a new connection did not hold. Without an answer: ${waiting}. Agents on other computers reach this agent through that relay.\n`
        + 'GET /threadline/health says why (agentRelay.state). One line follows when the connection is back; no other letter comes before that.')) {
        d.store.set(KEY, { session });
      }
    },
    async over() {
      const open = told();
      if (!open) return;
      // The session that got the first letter gets the end of it, even when the setting names another one by now.
      if (d.session() && !await tell(open.session, 'The agent relay is reachable again', 'The connection to the agent relay is back on this machine. Waiting messages go out again.')) return;
      d.store.delete(KEY);
    },
  };
}
