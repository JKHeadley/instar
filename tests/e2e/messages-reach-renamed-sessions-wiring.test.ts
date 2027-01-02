/**
 * messages-reach-renamed-sessions (PR-A) — production wiring is alive.
 *
 * The production server (src/commands/server.ts) must pass REAL dependencies, not
 * no-ops: the resolver over this agent's own session records and the topic registry,
 * the sender notifier on both failure paths, the retry manager's local-only scope and
 * session-id pin, the undelivered counter, and boot recovery of pending notices.
 */
import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync(path.join(__dirname, '../../src/commands/server.ts'), 'utf8');
const routerBlock = src.slice(src.indexOf('const messageRouter = new MessageRouter('), src.indexOf('}, crossMachineDeps);'));
const retryBlock = src.slice(src.indexOf('const retryManager = new DeliveryRetryManager('), src.indexOf('retryManager.start();'));

describe('messages-reach-renamed-sessions wiring', () => {
  it('the router resolves over real session records and the topic registry', () => {
    expect(routerBlock).toMatch(/resolveSession: \(target: string, asOf: number\) => resolveSessionTarget\(target, \{/);
    expect(routerBlock).toMatch(/refusalAuditPath: path\.join\(config\.stateDir, '\.\.', 'logs', 'message-delivery-refusals\.jsonl'\)/);
    expect(routerBlock).toMatch(/sessions: state\.listSessions\(\)/);
    expect(routerBlock).toMatch(/sessionNameForTopic: \(topicId\) => sessionManager\.sessionNameForTopic\(topicId\)/);
    expect(routerBlock).toMatch(/reg\.isEnforcing\(reg\.getByTopic\(topicId\)\)/);
    expect(routerBlock).toMatch(/prefix: path\.basename\(config\.projectDir\)/);
  });

  it('a message for a closed conversation reaches the real start path, limits and stop record', () => {
    expect(routerBlock).toMatch(/waker: messageWaker,/);
    // A letter that waits here goes on to the computer that owns its conversation and is up.
    expect(routerBlock).toMatch(/conversationOn: \(target\) => conversationElsewhere\(\{\s*topicForListedName, operatorWroteAt, lastStop: \(topicId\) => operatorStopTimes\.lastStop\(topicId\),\s*ownerUp: [\s\S]{0,200}isOwnerReachableShared\(held\.ownerMachineId\)/);
    const wakerBlock = src.slice(src.indexOf('const messageWaker = new MessageWaker('), src.indexOf('const messageRouter = new MessageRouter('));
    expect(wakerBlock).toMatch(/start: \(\) => _ordersBridge\.startConversation,/);
    expect(wakerBlock).toMatch(/lastStop: \(topicId\) => operatorStopTimes\.lastStop\(topicId\)/);
    expect(wakerBlock).toMatch(/_cosLoop\?\.bindingSummary\(`telegram:\$\{topicId\}`\)/);
    expect(wakerBlock).toMatch(/max: sessionManager\.getMaxSessions\(\), running: sessionManager\.listRunningSessions\(\)\.length/);
    expect(src).toMatch(/const recordOperatorStop: [^\n]+ = \(topicId, by = 'owner-chat'\) => \{\s*operatorStopTimes\.record\(topicId, by\);/);
    expect(src).toMatch(/const recordStopAll = \(\): void => \{ [^}]*operatorStopTimes\.record\(null\); \};/);
  });

  it('both failure paths reach the sender notifier, and stats read its counter', () => {
    expect(routerBlock).toMatch(/onDeliveryFailure: \(envelope, reason\) => \{ void senderNotifier\.onFailure\(envelope, reason\); \}/);
    expect(routerBlock).toMatch(/undeliveredCounts: \(\) => Object\.fromEntries\(senderNotifier\.undelivered\)/);
    // Dead letters go through the router, which reports a remote-origin failure back to its
    // machine and hands a local one to onDeliveryFailure (the sender notifier, asserted above).
    expect(retryBlock).toMatch(/onDeadLetter: \(envelope, reason\) => \{ messageRouter\.reportTerminalFailure\(envelope, reason\); \}/);
    // relay-asof-holder-skew: a holderPending envelope is re-resolved by the router, never typed by name.
    expect(retryBlock).toMatch(/redeliverUnresolved: \(envelope, claim\) => messageRouter\.redeliverSameAgentLocal\(envelope, claim\)/);
  });

  it('returns transcript finds through the same machine router', () => {
    expect(retryBlock).toContain('onRead: (envelope) => messageRouter.reportTranscriptRead(envelope)');
  });

  it('the retry manager is scoped to local envelopes and checks the pinned session id', () => {
    expect(retryBlock).toMatch(/isLocalEnvelope: \(envelope\) =>/);
    expect(retryBlock).toMatch(/return !m \|\| m === 'local' \|\| m === machineId;/);
    expect(retryBlock).toMatch(/isPinnedSessionLive: \(tmuxSession, sessionId\) =>\s*sessionManager\.listRunningSessions\(\)\.some\(\(s\) => s\.tmuxSession === tmuxSession && s\.id === sessionId\)/);
  });

  it('a letter that waits is asked about at the sessions that hold it', () => {
    expect(retryBlock).toMatch(/stillHeld: \(envelope\) => sessionManager\.holdsTextFor\(envelope\.delivery\.resolvedSession \?\? envelope\.message\.to\.session\)/);
  });

  it('the notifier types through the real delivery path and flushes pending notices at boot', () => {
    expect(src).toMatch(/const senderNotifier = new SenderNotifier\(\{/);
    expect(src).toMatch(/const r = await messageDelivery\.deliverToSession\(session, notice\);/);
    expect(src).toMatch(/senderNotifier\.recover\(envs\.filter\(\(e\) => e\.delivery\.noticePending && !e\.delivery\.noticeSentAt\)\)/);
    // A letter that was given up lies in another folder: its marks and its waiting notice go through the store too.
    expect(src).toMatch(/await messageStore\.markNotice\(messageId, patch\);/);
    expect(src).toMatch(/void senderNotifier\.recover\(messageStore\.givenUpWithWaitingNotice\(\)\);/);
  });

  it('the production send entry point checks the destination before forwarding', () => {
    const routes = fs.readFileSync(path.join(__dirname, '../../src/server/routes.ts'), 'utf8');
    const sendRoute = routes.slice(routes.indexOf("router.post('/messages/send'"), routes.indexOf("router.post('/messages/ack'"));
    expect(sendRoute).toMatch(/assertMessageDestinationMachine\(to\.machine\);[\s\S]*ctx\.messageRouter\.send\(/);
  });

  it('the send route refuses caller-made notices and forces the sender fields', () => {
    const routes = fs.readFileSync(path.join(__dirname, '../../src/server/routes.ts'), 'utf8');
    expect(routes).toMatch(/if \(type === 'delivery-notice'\) \{/);
    expect(routes).toMatch(/ctx\.messageRouter\.forceLocalSender\(from\)/);
  });
});
