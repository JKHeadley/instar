import fs from 'node:fs';
import path from 'node:path';
import { expect, it } from 'vitest';

// CMT-2795 "is it alive": the production server wires SessionManager's
// never-started signal to the session restart path, and the production
// message-delivery tmux operations pass the queued-not-typed read through.
// Source-level wiring checks: the server's startup cannot be booted here without
// a live tmux, so these read the shipped initialization code itself.
const server = fs.readFileSync(path.resolve(process.cwd(), 'src/commands/server.ts'), 'utf8');

it('server startup restarts a never-started Codex session through the shared refresh path', () => {
  expect(server).toMatch(/wireCodexNeverStartedRestart\(sessionManager, \(\) => _sessionRefresh\);/);
  expect(server).toContain("import { wireCodexNeverStartedRestart } from '../core/codexNeverStartedPolicy.js';");
  const policy = fs.readFileSync(path.resolve(process.cwd(), 'src/core/codexNeverStartedPolicy.ts'), 'utf8');
  expect(policy).toContain("emitter.on('codexIncarnationNeverStarted'");
  expect(policy).toContain('refresh.refreshSession({');
});

it('server startup reports an earlier-session close to its sender, and replays the close log at boot', () => {
  expect(server).toMatch(/sessionManager\.on\('codexEarlierSessionRowClosed'[\s\S]{0,400}attributeEarlierSessionCloseout\(closeoutStore, closed\)/);
  expect(server).toMatch(/replayEarlierSessionCloseouts\(config\.stateDir, closeoutStore, rowState\)/);
  // The store tells the sender through the message router, also for a letter closed before that router exists.
  expect(server).toMatch(/tellSender: \(envelope, reason\) => tellSenderOfClose\(envelope, reason\)/);
  expect(server).toMatch(/tellSenderOfClose = \(envelope, reason\) => messageRouter\.reportTerminalFailure\(envelope, reason\);\n\s*for \(const \[envelope, reason\] of closedEarly\.splice\(0\)\)/);
  expect(server).toMatch(/notifyInboundLoss\(items, 'SUMMARY', earlierSessionCloseoutNotice\)/);
});

it('server startup builds message delivery on the production tmux operations', () => {
  expect(server).toMatch(/\.\.\.createMessageDeliveryTmuxOps\(\{ sessionManager, tmuxBin \}\)/);
  expect(server).toMatch(/new MessageDelivery\(messageFormatter, tmuxOps\)/);
});

it('the real SessionManager exposes the queued-not-typed read the delivery layer calls', async () => {
  const { SessionManager } = await import('../../src/core/SessionManager.js');
  expect(typeof SessionManager.prototype.consumeQueuedNotTyped).toBe('function');
  expect(typeof SessionManager.prototype.noteCodexNeverStarted).toBe('function');
});
