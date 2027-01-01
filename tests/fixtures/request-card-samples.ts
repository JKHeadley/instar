/**
 * One invented example of every request that can reach the owner as a card, for the exhaustive wording test and for the
 * pictures of the cards. Every name, address, number and file here is made up.
 */
import type { TrustChange } from '../../src/core/trustJourney/TrustJourneyStore.js';
import { TASK_STEP_KIND, TASK_STEP_TOOL } from '../../src/core/trustJourney/taskStep.js';
import type { SummaryLookups } from '../../src/core/trustJourney/requestCard.js';

export interface CardSample { id: string; what: string; change: TrustChange; reason?: string; title?: string; raises?: string[]; act?: { act: string; target: string };
  /** What happens, or to what, is not known: the call goes back to the agent, also with a reason. */ unclear?: true;
  /** The owner gets no card for this; the text says what happens instead. */ noCard?: string }

const FILE = 'invented0file0number0for0samples';
const FERN = 'fe'.repeat(16);
const act = (toolName: string, effectKind: string, input: Record<string, unknown>): TrustChange =>
  ({ kind: 'one-action', actionIdentity: 'sample', toolName, effectKind, input: JSON.stringify(input) }) as TrustChange;
const drive = (input: Record<string, unknown>) => act('mcp__google-workspace__manage_drive_access', 'google-workspace.modify', { user_google_email: 'juno@example.com', file_id: FILE, ...input });
const pr = (verb: string, input: Record<string, unknown>) => act(`mcp__codex_apps__github_${verb}_pull_request`, 'codex_apps.modify', { repository_full_name: 'JKHeadley/instar', ...input });
const line = (tool: string, input: Record<string, unknown>) => act(`mcp__threadline__threadline_${tool}`, 'threadline.modify', input);

export const SAMPLE_AGENT = 'Juno';
export const SAMPLE_LOOKUPS: SummaryLookups = {
  peerProfile: (ref) => (ref === FERN || ref === 'Fern' ? { displayName: 'Fern', fingerprint: FERN } : null),
  ackPeerProfile: () => ({ displayName: 'Fern', fingerprint: FERN }),
  thread: (id) => (id === 'sample-thread' ? { agent: FERN, since: '2026-11-03T18:00:00.000Z', subject: 'Garden plan' } : null),
  timeZone: 'America/Los_Angeles',
  incident: () => ({ service: 'calendar', operation: 'modify', previousLevel: 'autonomous' }),
};

export const CARD_SAMPLES: CardSample[] = [
  { id: '01', what: 'Drive person', change: drive({ action: 'grant', share_with: 'maya@example.com', role: 'writer' }), reason: 'Maya asked to add her notes to the trip plan before Friday.' },
  { id: '02', what: 'Drive public link', change: act('mcp__google-workspace__set_drive_file_permissions', 'google-workspace.modify', { user_google_email: 'juno@example.com', file_id: FILE, link_sharing: 'reader' }), reason: 'You asked me to send the party invitation to the whole class.' },
  { id: '03', what: 'Drive ownership', change: drive({ action: 'transfer_owner', new_owner_email: 'maya@example.com' }), reason: 'Maya takes over the reading list from January.' },
  { id: '04', what: 'Drive revoke', change: drive({ action: 'revoke', permission_id: '123' }), reason: 'The painter has finished and no longer needs the floor plan.', noCard: 'The agent ends the sharing at once and tells the owner in its next ordinary message.' },
  { id: '05', what: 'Pull request open', change: pr('create', { title: 'Calendar shows the right day', head: 'a', base: 'main' }), reason: 'The calendar was one day off for people west of London.' },
  { id: '06', what: 'Pull request update', change: pr('update', { pr_number: 12, title: 'Calendar shows the right day everywhere' }), title: 'Calendar shows the right day', reason: 'The title did not say that it works everywhere now.' },
  { id: '07', what: 'Pull request merge', change: pr('merge', { pr_number: 12 }), title: 'Calendar shows the right day', reason: 'It is tested, and two people reported the wrong day.' },
  { id: '08', what: 'Pull request close', change: pr('close', { pr_number: 12 }), title: 'Calendar shows the right day', reason: 'A smaller change already repaired this.' },
  { id: '09', what: 'pr-description-diff', change: { kind: 'pr-description-diff', actionIdentity: 'sample', toolName: 'sample', repository: 'JKHeadley/instar', prNumber: 12, title: 'Calendar shows the right day', entries: ['- It repairs the day.', '+ It repairs the day for people west of London.'], oldBodySha: 'a', newBodySha: 'b' } as unknown as TrustChange },
  { id: '10', what: 'Threadline send', change: line('send', { agentId: 'Fern', message: 'Can you share the recipe for Sunday?' }), reason: 'You asked me to find out what Fern cooks on Sunday.' },
  { id: '11', what: 'Threadline receipt', change: line('ack', { ackRefs: ['a'], summary: 'Fern sent a recipe.' }), reason: 'Fern waits to hear that the recipe arrived.', noCard: 'To a connected agent the receipt goes out by itself. To any other agent it is not sent, and the owner is not asked.' },
  { id: '12', what: 'Threadline trust grant', change: line('trust', { action: 'grant', agent: 'Fern', fingerprint: FERN, level: 'trusted' }), reason: 'Fern and I plan the garden together every week.' },
  { id: '13', what: 'Threadline trust revoke', change: line('trust', { action: 'revoke', fingerprint: FERN }), reason: 'The garden project with Fern is over.', noCard: 'The agent takes the trust back at once and tells the owner in its next ordinary message.' },
  { id: '14', what: 'Threadline pairing invite', change: line('pair', { action: 'invite' }), reason: 'You asked me to invite the agent of your book club.' },
  { id: '15', what: 'Threadline pairing start', change: line('pair', { action: 'start', fingerprint: FERN }), reason: 'Fern asked to plan the garden with me.' },
  { id: '16', what: 'Threadline pairing deny guidance', change: line('pair', { action: 'deny', fingerprint: FERN }), reason: 'You said you do not know this agent.', noCard: 'The agent only reads how a connection is refused. The refusal itself is the owner\'s.' },
  { id: '17', what: 'Threadline delete', change: line('delete', { threadId: 'sample-thread', confirm: true }), reason: 'You asked me to clear the old garden conversation.' },
  { id: '18', what: 'Threadline secret request', change: line('request_secret', { label: 'Garden Wi-Fi' }), reason: 'Your guest wants to enter the Wi-Fi password without sending it in a chat.' },
  { id: '19', what: 'Task step signing', change: act(TASK_STEP_TOOL, TASK_STEP_KIND, { operation: 'sign-artifact', target: 'Garden Planner 2', inputDigest: 'a'.repeat(64), signer: 'Example Garden Club', account: 'sample', destination: 'the test group', taskId: 'task-1', stepId: 'step-1', notAfter: '2027-01-05T18:00:00.000Z' }), reason: 'The test group can only open a signed version.' },
  { id: '20', what: 'one-action other', change: act('mcp__garden__water_plants', 'garden.write', { bed: 3 }), reason: 'The tomatoes are dry and no rain is expected today.', unclear: true,
    noCard: 'The call goes back to the agent, also with a reason, until it says what happens and to what.' },
  { id: '20b', what: 'one-action other, fully described', change: act('mcp__garden__water_plants', 'garden.write', { bed: 3, minutes: 10 }), act: { act: 'water garden bed 3 for 10 minutes', target: 'bed' }, reason: 'The tomatoes are dry and no rain is expected today.' },
  { id: '20c', what: 'one-action sign-in page', change: act('mcp__playwright__browser_type', 'playwright.sign-in', { element: 'Password field', text: 'invented-word' }), act: { act: 'sign in at library.example', target: 'library.example' }, reason: 'You asked me to renew the library card, and the site wants a sign-in.' },
  { id: '21', what: 'trust-grant', change: { kind: 'trust-grant', service: 'calendar', operation: 'write', level: 'autonomous' } as TrustChange, reason: 'You approve every calendar entry, about five a day.', raises: ['calendar write: approve-always → autonomous'] },
  { id: '22', what: 'autonomy-profile', change: { kind: 'autonomy-profile', from: 'supervised', to: 'autonomous' } as TrustChange, reason: 'You said I should finish the garden plan without stopping.', raises: ['agent autonomy supervised → autonomous', 'risky commands without asking first', 'approving its own evolution proposals'] },
  { id: '23', what: 'config-patch', change: { kind: 'config-patch', patch: { responseReview: { enabled: false } } } as unknown as TrustChange, reason: 'The check holds back every answer for a minute at the moment.', raises: ['turning off the response review'] },
  { id: '24', what: 'slack-role', change: { kind: 'slack-role', slackUserId: 'U000SAMPLE', displayName: 'Maya', role: 'admin', mode: 'register' } as TrustChange, reason: 'Maya looks after the club channel and should be able to tell me what to do there.' },
  { id: '25', what: 'board-policy', change: { kind: 'board-policy', policy: 'agent-cards-start' } as unknown as TrustChange, reason: 'You approved the last twenty of my own cards unchanged.', unclear: true,
    noCard: 'The request goes back to the agent, because a yes to it could not be carried out. The one that can is 26.' },
  { id: '26', what: 'board-policy-bound', change: { kind: 'board-policy-bound', cardText: 'Two of its own cards wait and would start now:\n1. Tidy the garden notes\n2. Sort the seed list', cardTextSha: 'a', count: 2, cohort: [], pausedIds: [] } as unknown as TrustChange },
  { id: '27', what: 'trust-recovery', change: { kind: 'trust-recovery', incidentId: 'inc-1' } as TrustChange, reason: 'I have changed forty entries without a mistake since then.' },
];
