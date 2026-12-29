import { parentPort } from 'node:worker_threads';
import { listCodexRollouts, type CodexListRequest, readTranscriptBatch, type TranscriptRequest } from './UsageLedgerTranscript.js';

if (!parentPort) throw new Error('Usage ledger transcript reader requires a worker');
const port = parentPort;
port.on('message', (request: TranscriptRequest | CodexListRequest) => {
  if ('root' in request) {
    port.postMessage({ batch: listCodexRollouts(request) });
    return;
  }
  void readTranscriptBatch(request).then(
    batch => port.postMessage({ batch }),
    (error: NodeJS.ErrnoException) => port.postMessage({ failed: true, code: error.code }),
  );
});
