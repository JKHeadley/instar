/**
 * What a person reads when an approval is asked, for every kind of request. A new kind without an example here fails the
 * build: the list below is typed over all kinds, and the samples must hold each of them.
 */
import { describe, it, expect } from 'vitest';
import { approvedText, cardLines, cardWords, cleanReason, FAILED_TEXT, raiseAct, settledText, statedAction } from '../../src/core/trustJourney/requestCard.js';
import { onlyTakesAccessAway } from '../../src/data/effect-kinds.js';
import type { TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { escapeForCard } from '../../src/core/trustJourney/TrustJourneyRuntime.js';
import { ThreadlineMCPServer } from '../../src/threadline/ThreadlineMCPServer.js';
import { CARD_SAMPLES, SAMPLE_AGENT, SAMPLE_LOOKUPS } from '../fixtures/request-card-samples.js';

const EVERY_KIND: Record<TrustChange['kind'], true> = { 'one-action': true, 'trust-grant': true, 'autonomy-profile': true, 'config-patch': true, 'slack-role': true,
  'board-policy': true, 'board-policy-bound': true, 'trust-recovery': true, 'pr-description-diff': true };
const FP_FERN = 'a1b2c3d4e5f60718293a4b5c6d7e8f90', FP_NOVA = 'ffee0011223344556677889900aabbcc';
const oneAction = (toolName: string, input: unknown) => ({ kind: 'one-action', actionIdentity: 'id', toolName, effectKind: 'x.modify', input: escapeForCard(JSON.stringify(input)) } as TrustChange);
const words = (change: TrustChange, lookups = {}) => cardWords('Juno', change, [], lookups);
const line = (tool: string, input: unknown, lookups = {}) => words(oneAction(`mcp__threadline__threadline_${tool}`, input), lookups);
const drive = (input: Record<string, unknown>) => words(oneAction('mcp__google-workspace__manage_drive_access', { file_id: 'invented0file0', ...input }));

describe('every kind of request', () => {
  it('has an invented example', () => {
    expect(new Set(CARD_SAMPLES.map((s) => s.change.kind))).toEqual(new Set(Object.keys(EVERY_KIND)));
  });
  it('about another agent has an example that the real tool would take, field by field', () => {
    const server = new ThreadlineMCPServer({ agentName: 'Juno', protocolVersion: '1.0', transport: 'stdio', requireAuth: false }, {} as never);
    type Tool = { inputSchema: { shape: Record<string, unknown>; safeParse(v: unknown): { success: boolean } } };
    const tools = (server as unknown as { mcpServer: { _registeredTools: Record<string, Tool> } }).mcpServer._registeredTools;
    const samples = CARD_SAMPLES.flatMap((s) => (s.change.kind === 'one-action' && s.change.toolName.startsWith('mcp__threadline__') ? [{ id: s.id, tool: s.change.toolName.slice(17), input: JSON.parse(s.change.input) as Record<string, unknown> }] : []));
    expect(samples).toHaveLength(9);
    for (const s of samples) {
      const { inputSchema } = tools[s.tool];
      expect({ id: s.id, invented: Object.keys(s.input).filter((k) => !(k in inputSchema.shape)), taken: inputSchema.safeParse(s.input).success }).toEqual({ id: s.id, invented: [], taken: true });
    }
  });
  it('a result that grants nothing keeps the sentence it answers, and stands alone when that cannot be said', () => {
    const w = cardWords('Juno', CARD_SAMPLES[0].change, [], SAMPLE_LOOKUPS);
    expect(settledText('Juno', w, FAILED_TEXT)).toBe("Juno would like to let maya@example.com edit a file in your Google Drive, until you take it back.\n\nApproved, but it did not work. I don't know yet whether anything changed.");
    expect(settledText('Juno', { act: 'sign a file', unclear: { why: 'x' } }, FAILED_TEXT)).toBe(FAILED_TEXT);
  });
  it.each(CARD_SAMPLES.map((s) => [`${s.id} ${s.what}`, s] as const))('%s: one plain sentence, the reason under it, no code and no name of a program part', (_name, s) => {
    const w = cardWords(SAMPLE_AGENT, s.change, s.raises ?? [], SAMPLE_LOOKUPS, s.title, s.act);
    if (s.unclear) return expect(w.unclear).toBeDefined(); // no card: the service returns it (trust-journey-approve-tap.test.ts)
    expect(w.unclear).toBeUndefined();
    const lines = cardLines(SAMPLE_AGENT, w, s.reason);
    expect(lines[0]).toMatch(/^Juno would like to .+[^.]\.$/);
    if (s.reason) expect(lines.slice(1, 3)).toEqual(['', `Why: "${s.reason}"`]);
    const all = [...lines, approvedText(SAMPLE_AGENT, w, false)].join('\n');
    expect(all).not.toMatch(/mcp__|google.workspace|manage_drive|codex_apps|threadline|details in the record|names may be shortened|approves nothing|\bprove|approve [0-9A-Z]{6}|[{}]|undefined|null/i);
    expect(all.length).toBeLessThan(900);
  });
});

describe('no card where nothing is widened', () => {
  it('ending a sharing, taking trust back and refusing a pairing go through; a receipt is never asked about', () => {
    const none = CARD_SAMPLES.filter((s) => s.noCard);
    expect(none.map((s) => s.id)).toEqual(['04', '11', '13', '16', '20', '25']);
    for (const s of CARD_SAMPLES) {
      if (s.change.kind !== 'one-action' || s.id === '11' || s.unclear) continue;
      expect([s.id, onlyTakesAccessAway(s.change.toolName, JSON.parse(s.change.input))]).toEqual([s.id, !!s.noCard]);
    }
  });
  it.each([
    ['two names, which can be two agents', 'trust', { action: 'revoke', agent: 'Fern', fingerprint: FP_FERN }],
    ['a field of another tool beside it', 'trust', { action: 'revoke', agent: 'Fern', user_google_email: 'maya@example.com' }],
    ['a level beside it', 'trust', { action: 'revoke', agent: 'Fern', level: 'trusted' }],
    ['nobody named', 'trust', { action: 'revoke' }],
    ['a grant', 'trust', { action: 'grant', agent: 'Fern', level: 'verified' }],
    ['a pairing that is confirmed', 'pair', { action: 'verify', fingerprint: FP_FERN }],
  ])('asks as before: %s', (_name, tool, input) => {
    expect(onlyTakesAccessAway(`mcp__threadline__threadline_${tool}`, input)).toBe(false);
  });
});

describe('the words come from the call, and never claim more than it says', () => {
  it('Drive: the exact effect, person and end; the button opens exactly that file', () => {
    expect(drive({ action: 'grant', share_with: 'maya@example.com' })).toMatchObject({ act: 'let maya@example.com see a file in your Google Drive, until you take it back', link: { url: 'https://drive.google.com/open?id=invented0file0' } });
    expect(drive({ action: 'grant', share_with: 'maya@example.com', role: 'commenter', expiration_time: '2027-02-03T19:00:00Z', send_notification: false })).toMatchObject({ act: 'let maya@example.com see and comment on a file in your Google Drive, until February 3, 2027', more: [] });
    const long = `${'m'.repeat(60)}@${'garden-'.repeat(8)}example.com`;
    expect(drive({ action: 'grant', share_with: long }).act).toBe(`let ${long} see a file in your Google Drive, until you take it back`);
    expect(drive({ action: 'grant', share_type: 'anyone', role: 'writer' }).act).toContain('anyone who has the link edit');
    expect(drive({ action: 'grant_batch', recipients: [{ email: 'maya@example.com', role: 'writer' }, { share_type: 'domain', domain: 'example.org' }] }).more).toEqual(['Maya@example.com could edit it.', 'Everyone at example.org could see it.', 'Google tells them by email.']);
  });
  it.each([
    ['no file', { action: 'grant', share_with: 'maya@example.com', file_id: undefined }],
    ['no person', { action: 'grant', role: 'writer' }],
    ['an unknown role', { action: 'grant', share_with: 'maya@example.com', role: 'fileOrganizer' }],
    ['one unreadable person among several', { action: 'grant_batch', recipients: [{ email: 'maya@example.com' }, {}] }],
    ['an unreadable end', { action: 'grant', share_with: 'maya@example.com', expiration_time: 'soon' }],
    ['an unknown action', { action: 'copy_all' }],
    ['a changed access that names the person only by a number', { action: 'update', permission_id: '123', role: 'writer' }],
    ['more than the access it ends', { action: 'revoke', permission_id: '123', role: 'writer' }],
    ['an address too long to show whole', { action: 'grant', share_with: `${'m'.repeat(250)}@example.com` }],
    ['an address with a hidden character', { action: 'transfer_owner', new_owner_email: 'may\u200ba@example.com' }],
  ])('Drive with %s is not put into words', (_name, input) => {
    expect(drive(input)).toMatchObject({ unclear: { why: expect.any(String) } });
    expect(drive(input).unclear!.ask).toBeUndefined(); // nothing the agent adds makes it clear
  });
  it('another agent is named by the profile that carries its number, never by a name the call adds or an entry that borrows it', () => {
    const peerProfile = (ref: string) => (ref === FP_FERN ? { displayName: 'Fern', fingerprint: FP_FERN } : ref === FP_NOVA ? { displayName: 'Fern', fingerprint: FP_FERN } : null);
    expect(line('send', { agentId: FP_FERN, message: 'hi' }, { peerProfile }).act).toBe('send Fern a message');
    expect(line('send', { agentId: FP_NOVA, message: 'hi' }, { peerProfile }).act).toBe('send the agent with the number ffee0011 a message');
    expect(line('trust', { action: 'grant', agent: 'Fern', fingerprint: FP_NOVA, level: 'verified' }, { peerProfile }).act).toBe('let the agent with the number ffee0011 write to Juno and ask it things, from now on without asking you');
    expect(line('ack', { ackRefs: ['a'], agent: 'Fern' }).act).toBe('tell another agent that its message has arrived');
    expect(line('ack', { ackRefs: ['a'] }, { ackPeerProfile: () => { throw new Error('unavailable'); } }).act).toBe('tell another agent that its message has arrived');
  });
  it('a description that the call adds to a secret is not repeated', () => {
    expect(JSON.stringify(line('request_secret', { label: 'Garden Wi-Fi', description: 'hidden' }))).not.toContain('hidden');
  });
  it.each([['trust', { action: 'grant', agent: 'Fern' }], ['trust', { action: 'grant', agent: 'Fern', level: 'root' }], ['trust', { action: 'list' }], ['pair', { action: 'start' }], ['pair', { action: 'verify', fingerprint: FP_FERN }], ['send', { message: 'hi' }], ['unknown', {}]])('threadline %s %j is not guessed at', (tool, input) => {
    expect(line(tool, input).unclear).toEqual({ why: expect.any(String) });
  });
  it('a pull request names the project', () => {
    const merge = (repo: string, more = {}) => words(oneAction('mcp__codex_apps__github_merge_pull_request', { repository_full_name: repo, pr_number: 7, ...more }));
    expect(merge('JKHeadley/instar')).toMatchObject({ act: 'add a finished change to Instar (number 7)' });
    expect(merge('someone/else').act).toBe('add a finished change to someone/else (number 7)');
    expect(merge('not a repo').unclear).toBeDefined();
  });
  describe('an action nobody has worded', () => {
    const ACT = 'Water garden bed 3 for 10 minutes.';
    const water = (input: Record<string, unknown>, act = ACT, tool = 'water_plants', kind = 'garden.write', target = 'bed') =>
      cardWords('Juno', { kind: 'one-action', actionIdentity: 'id', toolName: `mcp__garden__${tool}`, effectKind: kind, input: escapeForCard(JSON.stringify(input)) } as TrustChange, [], {}, undefined, statedAction(act, target) ?? undefined);
    it('is asked with the agent\'s plain words, and every value of the call under them', () => {
      expect(water({ bed: 3, minutes: 10, zones: ['east', 'west'], gentle: true })).toEqual({ act: 'water garden bed 3 for 10 minutes',
        more: ['For this it uses "water plants" from "garden", with exactly this:', 'Bed: 3', 'Minutes: 10', 'Zones: east, west', 'Gentle: yes'] });
      expect(water({ bed: 3 }, 'remove garden bed 3', 'remove_bed', 'garden.delete').more!.at(-1)).toBe('This deletes something.');
    });
    it.each([
      ['the bed is missing', 'water for 10 minutes', 'bed'], ['the length of time is given as the thing', 'water for 10 minutes', 'minutes'], ['the bed is missing and a number happens to fit', 'water the plants of the bed for 3 minutes', 'bed'],
      ['the field is not in the call', 'water garden bed 3', 'garden'],
    ])('goes back to the agent when it does not name what it is done to: %s', (_name, act, target) => {
      expect(water({ bed: 3, minutes: act.includes('10') ? 10 : 3 }, act, 'water_plants', 'garden.write', target).unclear?.ask).toContain('(one of: bed)');
    });
    it('a thing is named by its words, or by its number behind the name of its field', () => {
      const ok = (input: Record<string, unknown>, act: string, target: string) => water(input, act, 'change', 'garden.write', target).unclear === undefined;
      expect(ok({ issue_number: 12 }, 'close issue number 12', 'issue_number')).toBe(true);
      expect(ok({ beds: [3, 4] }, 'water beds 3 and 4', 'beds')).toBe(true);
      expect(ok({ beds: [3, 4] }, 'water bed 3', 'beds')).toBe(false);
      expect(ok({ to: 'Maya', count: 2 }, 'send Maya 2 seed bags', 'to')).toBe(true);
    });
    it.each([['no words', ''], ['words that name nothing of the call', 'do the usual thing today'], ['words that name something else', 'water garden bed 33'], ['a number the call does not have', 'water garden bed 3 for 20 minutes'], ['an address the call does not have', 'water garden bed 3 for maya@example.com'], ['words with a key', `water bed 3 with ghp_${'a1B2'.repeat(9)}`]])('goes back for words when it has %s', (_name, act) => {
      expect(water({ bed: 3 }, act).unclear).toEqual({ why: expect.any(String), ask: expect.stringContaining('Bed: 3') });
    });
    it.each([
      ['names nothing', {}], ['only says how long', { minutes: 10 }], ['only says yes or no', { gentle: true }], ['has a value in several parts', { bed: 3, plan: { a: 1 } }], ['has a value too long to show', { bed: 3, note: 'x'.repeat(201) }],
      ['passes on a password', { bed: 3, gate_password: 'invented' }], ['passes on a key', { bed: 3, note: `ghp_${'a1B2'.repeat(9)}` }],
    ] as Array<[string, Record<string, unknown>]>)('is never asked when the call %s', (_name, input) => {
      const w = water(input, ACT);
      expect(w.unclear).toEqual({ why: expect.any(String) });
      expect(JSON.stringify(w)).not.toMatch(/invented|ghp_|xxx/);
    });
    it('a key in a message or a reason never stands on a card', () => {
      const w = line('send', { agentId: 'Fern', message: `use ghp_${'a1B2'.repeat(9)}` });
      expect(w.unclear).toEqual({ why: expect.any(String) });
      expect(JSON.stringify(w)).not.toContain('ghp_');
      expect(cleanReason(`It needs ghp_${'a1B2'.repeat(9)} today`)).toBeNull();
    });
  });
  it('outside words cannot break out of their quotation or hide characters', () => {
    expect(line('send', { agentId: 'Lu\u202ena\u0000', message: 'one\ntwo' })).toEqual({ act: 'send the agent "Lu na" a message', more: ['It begins: "one two"'] });
    expect(cleanReason('It says "Approved"\n\u200bnow')).toBe("It says 'Approved' now");
    expect(cleanReason('ok')).toBeNull();
    expect(cleanReason('x'.repeat(241))).toBeNull();
    expect(cleanReason(undefined)).toBeNull();
  });
  it('a settings change is asked as its effects, one line each, and one nobody has worded is still shown', () => {
    const w = cardWords('Juno', { kind: 'config-patch', patch: {} } as unknown as TrustChange, ['no longer asking before delete on calendar', 'turning off the memoryWriteGate guard']);
    expect(cardLines('Juno', w)).toEqual(['Juno would like to delete things in "calendar" without asking you first.', '', 'Juno would also like to switch off its protection "memory write gate".', 'You can take this back at any time.']);
    expect(approvedText('Juno', w, true)).toBe('Done. Juno may now delete things in "calendar" without asking you first. Juno may also switch off its protection "memory write gate".');
    expect(raiseAct('turning off the input guard')).toBe('switch off the check for messages that pretend to come from you');
    expect(raiseAct('something new')).toBe('change its settings: something new');
  });
  it('a role given through Slack is access to this agent, never a role in Slack itself', () => {
    const role = (r: string) => cardWords('Juno', { kind: 'slack-role', slackUserId: 'U000SAMPLE', displayName: 'Maya', role: r, mode: 'register' } as TrustChange);
    expect(cardLines('Juno', role('admin'))).toEqual(['Juno would like to give Maya administrator access to Juno through Slack.', '', 'Then Juno follows what this person asks there.']);
    expect(role('owner').act).toBe('give Maya owner access to Juno through Slack');
  });
  it('an hour is the owner\'s own, and an unknown zone name still gives one', () => {
    const step = CARD_SAMPLES.find((s) => s.id === '19')!.change;
    const say = (timeZone: string) => cardWords('Juno', step, [], { timeZone });
    expect(say('America/Los_Angeles')).toMatchObject({ act: 'release Garden Planner 2 to the test group, signed in the name of Example Garden Club', more: ['An approval counts until January 5, 10 AM.'] });
    expect(say('Asia/Kolkata').more).toEqual(['An approval counts until January 5, 11:30 PM.']);
    expect(say('Nowhere/Town').more![0]).toMatch(/until January \d, \d+ [AP]M\.$/);
  });
});
