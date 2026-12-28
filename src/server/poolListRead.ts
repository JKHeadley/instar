import { ConversationPeerPages, waitingFields, type PeerPart } from './conversationPeerPages.js';

/** Only normalized route errors cross the read boundary. A refusal invalidates any earlier page. */
export class ListFailure extends Error {
  constructor(reason: string, readonly silent = false) { super(reason); }
}

/** One instance per route and server. Only the request-local result collects missing machines.
 * The loader returns data, never writes into a response: it can finish after the caller has left. */
export function poolList<T>(waitMs: number, keep = true) {
  const pages = new ConversationPeerPages<T>({ waitMs, maxPages: keep ? 32 : 0, maxBytes: keep ? 4 * 1024 * 1024 : 0 });
  const begin = (machines: readonly { machineId: string }[], includeWaiting = false) => {
    pages.retain(machines.map(m => m.machineId));
    const missing = new Map<string, PeerPart<T>>();
    return {
      async read(machineId: string, key: string, load: () => Promise<T>, mark: (reason: string) => void, displayOnly = false): Promise<T | undefined> {
        const part = await pages.read(machineId, key, async () => {
          try {
            const value = await load();
            return { kind: 'page', value, bytes: keep ? Buffer.byteLength(JSON.stringify(value)) : 0 };
          } catch (err) { // @silent-fallback-ok — named by mark, also when showing earlier rows
            if (err instanceof ListFailure) return { kind: 'failed', reason: err.message, silent: err.silent };
            if (err instanceof Error && err.message.startsWith('signed pool read refused:')) {
              return { kind: 'failed', reason: 'unauthorized', silent: false };
            }
            const timeout = err instanceof Error && ['TimeoutError', 'AbortError'].includes(err.name);
            const invalid = err instanceof SyntaxError;
            return { kind: 'failed', reason: timeout ? 'timeout' : invalid ? 'invalid-body' : 'unreachable', silent: !invalid };
          }
        });
        if ('fresh' in part) return part.fresh.kind === 'page' ? part.fresh.value : undefined;
        missing.set(machineId, part);
        if (!displayOnly || part.state === 'failed' || !part.page) mark(part.reason === 'deadline' ? 'timeout' : part.reason);
        return part.page?.value;
      },
      forget(machineId: string) { pages.forget(machineId); },
      // Include machines skipped before a fetch (offline, refused URL, cap).
      fields(failed: readonly { machineId: string }[]) {
        if (!includeWaiting) return {};
        for (const { machineId } of failed) if (!missing.has(machineId)) {
          missing.set(machineId, { machineId, state: 'failed', reason: 'unavailable', page: null });
        }
        return waitingFields([...missing.values()]);
      },
    };
  };
  return Object.assign(begin, { forget: (machineId: string) => pages.forget(machineId) });
}
