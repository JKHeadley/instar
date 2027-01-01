/**
 * docs/specs/backup-email-sending.md, Using it: a job with `deliver: ['email']` hands its report to the email
 * sender in the same completion bookkeeping that records the run, with the row id on the run record
 * (`emailOutboxId`); the body is the transcript's final message; Quiet by Default holds (a quiet run is marked
 * `quiet` and nothing is sent); an email-only job sends nothing to Telegram; the topic copy is redacted where the
 * topic has other readers; and the reconciliation sweep finds an unmarked completed run exactly once.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

const transcript = vi.hoisted(() => ({ owner: '' }));
vi.mock('../../src/scheduler/jobTranscriptEvidence.js', () => ({
  findClaudeJobTranscript: vi.fn(() => null),
  readJobTranscriptEvidence: vi.fn(() => ''),
  renderJobReportForOwner: vi.fn(() => transcript.owner),
}));

import { JobScheduler } from '../../src/scheduler/JobScheduler.js';
import { JobRunHistory } from '../../src/scheduler/JobRunHistory.js';
import { createTempProject, createMockSessionManager, createSampleJobsFile } from '../helpers/setup.js';
import type { TempProject, MockSessionManager } from '../helpers/setup.js';
import type { JobDefinition } from '../../src/core/types.js';
import { TelegramOriginHoldError } from '../../src/messaging/telegram-origin/types.js';

const job = (over: Partial<JobDefinition>): JobDefinition => ({
  slug: 'daily-report', name: 'Daily Report', description: 'd', schedule: '0 9 * * *', priority: 'medium',
  expectedDurationMinutes: 5, model: 'sonnet', enabled: true, execute: { type: 'prompt', value: 'report' }, ...over,
} as JobDefinition);

describe('JobScheduler → email reports', () => {
  let project: TempProject;
  let mockSM: MockSessionManager;
  let scheduler: JobScheduler;
  let submitted: Array<{ executionId: string; subject: string; ownerText: string; topicText: string; reconcile?: boolean }>;
  let telegramSends: Array<{ topicId: number; text: string }>;

  const setUp = (jobs: JobDefinition[]) => {
    const jobsFile = createSampleJobsFile(project.stateDir, jobs);
    scheduler = new JobScheduler(
      { jobsFile, enabled: true, maxParallelJobs: 2, quotaThresholds: { normal: 50, elevated: 70, critical: 85, shutdown: 95 } },
      mockSM as any, project.state, project.stateDir,
    );
    scheduler.setTelegram({
      sendToTopic: async (topicId: number, text: string) => { telegramSends.push({ topicId, text }); return { messageId: telegramSends.length }; },
      findOrCreateForumTopic: async () => ({ topicId: 77 }),
      closeForumTopic: async () => undefined,
    } as any);
    scheduler.emailReports = { submitReport: (input) => { submitted.push(input); return `em-run-${input.executionId.slice(-8)}`.toLowerCase().replace(/[^a-z0-9-]/g, '0'); } };
  };

  beforeEach(() => {
    project = createTempProject();
    mockSM = createMockSessionManager();
    submitted = [];
    telegramSends = [];
    transcript.owner = '';
  });
  afterEach(() => { scheduler?.stop(); project.cleanup(); vi.clearAllMocks(); });

  async function complete(slug: string, opts: { output?: string; failed?: boolean } = {}) {
    scheduler.start();
    await scheduler.triggerJob(slug, 'test');
    await new Promise(r => setTimeout(r, 50));
    const session = mockSM._sessions[mockSM._sessions.length - 1];
    session.status = opts.failed ? 'failed' : 'completed';
    session.claudeSessionId = '83b5539f-a945-4ff5-ad8d-22b0d609e38c';
    project.state.saveSession(session);
    if (opts.output !== undefined) mockSM.captureOutput = (() => opts.output) as any;
    await scheduler.notifyJobComplete(session.id, session.tmuxSession);
  }
  const lastRun = (slug: string) => new JobRunHistory(project.stateDir).query({ slug }).runs[0];

  it('emails the transcript’s final message, marks the run, and an email-only job sends nothing to Telegram', async () => {
    setUp([job({ deliver: ['email'], telegramNotify: true, topicId: 12 })]);
    transcript.owner = 'The full report: three things happened.';
    await complete('daily-report', { output: 'pane tail' });
    expect(submitted).toHaveLength(1);
    expect(submitted[0]).toMatchObject({ subject: 'Daily Report: Done', ownerText: 'The full report: three things happened.' });
    expect(submitted[0].topicText).toContain('The full report');
    expect(lastRun('daily-report').emailOutboxId).toMatch(/^em-run-/);
    expect(telegramSends).toHaveLength(0);
  });

  it('keeps a long handoff out of Telegram and the stored result while saving the note', async () => {
    setUp([job({ telegramNotify: true, topicId: 12 })]);
    const result = 'Survey finished.\nThe pond is clear.\nThe path is open.';
    const note = 'Inspect the reeds.\n'.repeat(36).trim();
    await complete('daily-report', { output: `${result}\n[HANDOFF]${note}[/HANDOFF]` });
    expect(telegramSends).toHaveLength(1);
    expect(telegramSends[0].text).toContain(result);
    expect(telegramSends[0].text).not.toMatch(/HANDOFF|reeds/);
    expect(lastRun('daily-report')).toMatchObject({ outputSummary: result, handoffNotes: note });
  });

  it('keeps a note alone out of both channels and the email retry sweep', async () => {
    setUp([job({ deliver: ['telegram', 'email'], telegramNotify: true, topicId: 12 })]);
    transcript.owner = '[HANDOFF]Inspect the reeds.[/HANDOFF]';
    await complete('daily-report', { output: transcript.owner });
    expect(telegramSends).toHaveLength(0);
    expect(submitted).toHaveLength(0);
    const run = lastRun('daily-report');
    expect(run.outputSummary).toBeUndefined();
    expect(run.handoffNotes).toBe('Inspect the reeds.');
    expect(run.emailOutboxId).toBe('quiet');
    expect(scheduler.reconcileEmailReports(0)).toBe(0);
  });

  it('removes every handoff from the transcript email and its topic copy', async () => {
    setUp([job({ deliver: ['email'], telegramNotify: true })]);
    transcript.owner = 'Pond clear.[handoff]reeds[/handoff] Path open.\n[HANDOFF]bank[/HANDOFF]';
    await complete('daily-report', { output: 'pane tail' });
    expect(submitted[0].ownerText).toBe('Pond clear. Path open.');
    expect(submitted[0].topicText).not.toMatch(/handoff|reeds|bank/i);
  });

  it('checks attention in the original pane but clips the email only after removing notes', async () => {
    setUp([job({ deliver: ['email'] })]);
    const output = 'Survey finished.\n[HANDOFF][ATTENTION]' + 'x'.repeat(4100) + '[/HANDOFF]';
    await complete('daily-report', { output });
    expect(submitted[0].ownerText).toBe('Survey finished.');
  });

  it('telegram and email: both', async () => {
    setUp([job({ deliver: ['telegram', 'email'], telegramNotify: true, topicId: 12 })]);
    transcript.owner = 'report';
    await complete('daily-report', { output: 'pane tail with content' });
    expect(submitted).toHaveLength(1);
    expect(telegramSends).toHaveLength(1);
  });

  it('Quiet by Default holds: a routine on-alert run is marked quiet and nothing is emailed', async () => {
    setUp([job({ deliver: ['email'] })]);
    transcript.owner = 'all fine';
    await complete('daily-report', { output: 'all fine' });
    expect(submitted).toHaveLength(0);
    expect(lastRun('daily-report').emailOutboxId).toBe('quiet');
  });

  it('an on-alert run that fails, or signals attention, is emailed', async () => {
    setUp([job({ deliver: ['email'] })]);
    transcript.owner = 'Something needs you.\n[ATTENTION]';
    await complete('daily-report', { output: '' });
    expect(submitted).toHaveLength(1);
  });

  it('with no transcript text the email carries the status line', async () => {
    setUp([job({ deliver: ['email'], telegramNotify: true })]);
    await complete('daily-report', { output: '' });
    expect(submitted[0].ownerText).toBe('Daily Report: Done');
  });

  it('the topic copy is redacted where the topic has other readers; the owner text is not', async () => {
    setUp([job({ deliver: ['email'], telegramNotify: true, topicId: 12 })]);
    scheduler.notifyDestinationHasOtherReaders = () => true;
    transcript.owner = 'private owner detail';
    await complete('daily-report', { output: 'x' });
    expect(submitted[0].ownerText).toBe('private owner detail');
    expect(submitted[0].topicText).not.toContain('private owner detail');
    expect(submitted[0].topicText).toContain('available to the agent owner');
  });

  it('an email-only job whose row was not written (no run id after a restart) still reaches Telegram', async () => {
    setUp([job({ deliver: ['email'], telegramNotify: true, topicId: 12 })]);
    scheduler.emailReports = { submitReport: () => null };
    transcript.owner = 'report';
    await complete('daily-report', { output: 'pane tail' });
    expect(telegramSends).toHaveLength(1);
  });

  it('a job without deliver never touches the email sender', async () => {
    setUp([job({ telegramNotify: true, topicId: 12 })]);
    await complete('daily-report', { output: 'some output' });
    expect(submitted).toHaveLength(0);
    expect(lastRun('daily-report').emailOutboxId).toBeUndefined();
    expect(telegramSends).toHaveLength(1);
  });

  it('a job whose pane is already gone keeps its final message: stored, handed on, and its alert is sent', async () => {
    setUp([job({ topicId: 12 })]);
    transcript.owner = 'The backup is full.\n[ATTENTION]\n[HANDOFF]look at disk 2[/HANDOFF]';
    await complete('daily-report', { output: '' });
    expect(lastRun('daily-report').outputSummary).toContain('The backup is full.');
    expect(scheduler.getRunHistory().getLastHandoff('daily-report')?.handoffNotes).toBe('look at disk 2');
    expect(telegramSends).toHaveLength(1);
    expect(telegramSends[0].text).toContain('The backup is full.');
  });

  it('the alert of a job without a topic goes to the shared alerts topic and opens no new one', async () => {
    setUp([job({})]);
    project.state.set('agent-attention-topic', 55);
    transcript.owner = 'The backup is full.\n[ATTENTION]';
    await complete('daily-report', { output: '' });
    expect(telegramSends.map(s => s.topicId)).toEqual([55]);
    expect(scheduler.getJobs()[0].topicId).toBeUndefined();
  });

  it.each([false, true])('a recovered message without an alert is stored and stays quiet (failed: %s)', async (failed) => {
    setUp([job({ topicId: 12 })]);
    transcript.owner = 'nothing new';
    await complete('daily-report', { output: '', failed });
    expect(lastRun('daily-report').outputSummary).toBe('nothing new');
    expect(telegramSends).toHaveLength(0);
  });

  it('text still in the pane is used as it is', async () => {
    setUp([job({ topicId: 12 })]);
    transcript.owner = 'from the transcript';
    await complete('daily-report', { output: 'from the pane' });
    expect(lastRun('daily-report').outputSummary).toBe('from the pane');
  });

  it('the reconciliation sweep gives an unmarked completed run one status-line row, and never again', async () => {
    setUp([job({ deliver: ['email'], telegramNotify: true })]);
    const history = new JobRunHistory(project.stateDir);
    const runId = history.recordStart({ slug: 'daily-report', sessionId: 's1', trigger: 'scheduled' } as any);
    history.recordCompletion({ runId, result: 'success' });
    // The scheduler reads its own history instance; reload it from disk through a fresh scheduler.
    setUp([job({ deliver: ['email'], telegramNotify: true })]);
    scheduler.start();
    expect(scheduler.reconcileEmailReports(0)).toBe(1);
    expect(submitted[0]).toMatchObject({ reconcile: true, subject: 'Daily Report: Done' });
    expect(scheduler.reconcileEmailReports(0)).toBe(0);
  });

  it('deliverJobReport creates the topic lazily and is ok only on Telegram’s acknowledgment', async () => {
    setUp([job({})]);
    scheduler.start();
    const j = scheduler.getJobs()[0];
    expect(await scheduler.deliverJobReport(j, 'copy')).toEqual({ ok: true, messageId: 1 });
    expect(j.topicId).toBe(77);
    scheduler.setTelegram({ sendToTopic: async () => { throw new Error('down'); }, findOrCreateForumTopic: async () => { throw new Error('down'); } } as any);
    expect(await scheduler.deliverJobReport(j, 'copy')).toEqual({ ok: false });
  });

  it('a report nobody knows the fate of goes out once, and one letter asks the job\u2019s own session to look', async () => {
    setUp([job({ tags: ['owner:example-owner'] })]);
    project.state.set('agent-attention-topic', 9); // a job without its own topic reports there
    const told: Array<{ session: string; body: string }> = [];
    scheduler.setFailureOwnerNotifier({ fallbackSession: () => 'example-fallback', send: async (session, _subject, body) => { told.push({ session, body }); return true; } });
    const messenger = vi.fn(async () => undefined);
    scheduler.setMessenger({ send: messenger } as any);
    const sendToTopic = vi.fn(async () => { throw new TelegramOriginHoldError('example-cut', 'op-example-1', 'outcome-unknown'); });
    scheduler.setTelegram({ sendToTopic, findOrCreateForumTopic: async () => ({ topicId: 77 }) } as any);
    await complete('daily-report', { output: '[ATTENTION] The pond is low.' });
    await vi.waitFor(() => expect(told).toHaveLength(1));
    expect(sendToTopic).toHaveBeenCalledTimes(1);
    expect(messenger).not.toHaveBeenCalled();
    expect(told[0].session).toBe('example-owner');
    expect(told[0].body).toContain('/telegram/origins/operations/op-example-1/outcome');
    expect(told[0].body).toContain('Do not send it again');
    // The email fallback keeps its own repeats, so it gets the answer and no letter goes out.
    expect(await scheduler.deliverJobReport(scheduler.getJobs()[0], 'copy')).toEqual({ ok: false, unknown: 'op-example-1' });
    expect(told).toHaveLength(1);
  });
});
