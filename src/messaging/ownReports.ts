import type { QuietNotification } from './QuietNotificationStore.js';

/** The feed's own category name for the folded reports: a read of them only, never a category a sender may use. */
export const OWN_REPORTS = 'own-reports';

/** A name or a number inside a report. It never reaches over the end of a sentence or a dash, so nothing can be told after it. */
const X = String.raw`(?:[^\n.!?—–]|[.!?](?=\S)){1,200}`;
/** The names of checks; one of them holds a dash itself. */
const CHECKS = String.raw`(?:[^\n.!?—–]|[.!?](?=\S)|(?<=Stacked PR )—(?= retarget to main before merging)){1,4000}`;
/** The names of watched action classes; the feed may cut the last one. */
const CLASSES = String.raw`[a-z0-9-]+(?:, [a-z0-9-]+)*,?`;
/** The feed cuts a long text: a report may end anywhere inside this last sentence. */
const upTo = (end: string): string => [...end].reduceRight((rest, c) => `(?:${c.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}${rest})?`, '');
/** A report line by line, or as one text where a later line repeats the first. */
type Report = readonly [first: RegExp, further: RegExp] | RegExp;
const exactly = (whole: string): RegExp => new RegExp(`^(?:${whole})$`, 'u');
/** One whole report: its first line, and what each further line may be. One line more or one word after it, and it is no longer this report. */
const whole = (first: string, ...further: string[]): Report => [new RegExp(`^(?:${first})$`, 'u'), new RegExp(`^(?:${further.join('|') || '(?!)'})$`, 'u')];

const REASON = String.raw`(?:degradation:[\w.:-]+(?: [\w.-]+)?|disk-low|disk-critical|llm-unreliable)`;
const NOT_RUNNING = whole(`Scheduled job "${X}" is not running: it has not finished a run since ${X}, and it was due again by now\\.`, String.raw`Open the job \(its runs, skips and Run now\): \S+`);
/**
 * The reports that fold: a named program AND the whole text of a report it is known to write. A new program, a new
 * report and a known report that goes on with anything else stay on top until somebody names them here.
 */
const REPORTS = new Map<string, Report[]>([
  ['promotion-catch-up', [whole(String.raw`Review missed job: \S+`, String.raw`Job \S+ has a missed or uncertain occurrence after a lease takeover\. Review it before choosing a manual run\.`)]],
  ['work-admission', [whole('This machine is overloaded and has stopped taking new work', String.raw`Load verdict: \w+\. New automatic work waits until it eases; one recovery session stays free\.`)]],
  ['conversation-identity', [whole('A token-less session is still opening durable state', `A durable-state open \\(${X}\\) arrived without a bind token ${X}\\. The bind SUCCEEDED \\(legacy behavior\\); ${upTo('respawn long-lived sessions to close the window')}(?: \\(${X}\\)\\.)?`)]],
  ['lease-job-coverage', [whole('Scheduled jobs need review after lease handoff', `Local job catalog is incomplete; coverage cannot be proven(?:\\. Check ${X}\\.)?`, String.raw`[\w.-]+: [\w -]{1,60} \(seen on ${X}\)`, String.raw`Coverage uncertain for \d+ peer\(s\): ${X}`)]],
  ['agent-worktree-detector', [whole(String.raw`\d+ worktree\(s\) placed outside agent homes`, String.raw`(?:\S+, )*\S+(?: … and \d+ more)? — sandbox-revoke risk\.`),
    whole('Worktree detector skipped', String.raw`git worktree list against \S+ did not return within \d+ms`)]],
  ['self-action-governor', [whole('Self-action classes in observe limbo', String.raw`These classes have either met their promotion criterion for \d+\+ days without an enforce flip, or are storming in observe \(sustained would-deny\): [\w:, -]+(?:\. ${upTo('The flip stays the operator\'s; "measured forever, enforcing never" must not drift silently (Close the Loop).')})?`),
    whole('Request flood detected', String.raw`Over the last \d+ days, the limits would have blocked more than a quarter of requests for ${CLASSES}${upTo('. Observation continues.')}`),
    whole('Observed actions are ready for promotion', String.raw`For \d+ days, ${CLASSES}${upTo(' met the criteria for enforcing limits. You decide whether to turn enforcement on.')}`)]],
  ['evolution-overdue-check', [whole('Evolution actions are overdue', String.raw`\d+ overdue, \d+ pending over \d+h`), NOT_RUNNING]],
  ['credential-repointing', [whole('Credential rebalancer', String.raw`no eligible non-walling rescue target for (?:critical )?slot \S+`)]],
  ['resume-queue', [whole(String.raw`Resume queue: \d+ notices? \([\w×:, -]+\)`,
    String.raw`A session I closed is waiting to come back, but the machine is under [\w/]+ pressure, so I'm holding the restart until it eases — I'm not ignoring it\. I'm freeing resources in the meantime; message me to retry, or I'll bring it back automatically once there's headroom\.`,
    String.raw`A queued resume for ${X} was dropped: [\w-]+ \([\w ]+\)\.`)]],
  ['green-pr-automerge', [whole('The merge watcher could not read the full pull request list', String.raw`The listing for \S+ failed on page \d+ \(${X}\)\. The watcher skipped automatic selection for this pass\. Check the listing error in the watcher log\.`)]],
  ['threadline-symmetry-diverged', [whole('Threadline history diverged from peer', String.raw`The canonical log for thread \S+ disagrees with the peer's reported history \(count/checksum mismatch\)\. This is advisory — it never blocks a message; an upgraded peer can converge via backfill\.`)]],
  ['rope-recovery-probe', [whole(String.raw`Mesh rope \w+ not recovering`, String.raw`The \w+ rope to ${X} has failed \d+ recovery probes; probing continues at the floor rate \(\d+ min\)\.`),
    whole(String.raw`Mesh rope \w+ answers probes but stays demoted`, String.raw`The \w+ rope to ${X} has answered \d+ consecutive recovery probes but has not reclaimed preferred status — latency above the reclaim bar\. ${upTo('Probing continues at the floor cadence.')}`)]],
  ['threadline-negotiator-failopen', [whole(String.raw`Threadline single-negotiator: lease unavailable \(fail-open\)`, String.raw`Single-voice was NOT enforced for one send on thread \S+ \(session \S+\)\. Reason: [\w-]+\.`)]],
  ['app-media', [whole('Cannot tell whether app files have a second copy', `For over 2 hours this machine could not measure how many app files exist only here: ${X}\\.`)]],
  // Two programs pass on what many others report.
  ['degradation', [
    whole('Green-PR auto-merge needs attention', String.raw`PR #\d+ red for \d+h — ${CHECKS}`),
    whole('Local Verify: (?:a test|this) machine is short of memory', String.raw`This machine is short of memory \(${X}\), so it has stopped starting tests of its own\. Tests it hands to other machines continue\. It starts again by itself when memory recovers; if it stays short, it still runs one test every \d+ minutes so merging never stops completely\. To help now: quit what is using the memory on this machine\.`,
      String.raw`A test machine \([\w-]+\) is short of memory \(${X}\), so it is out of the test line\. The other machines keep testing\. It comes back by itself when memory recovers\. To help now: quit what is using the memory on that machine\.`),
    whole(String.raw`Local Verify: PR #\d+ cannot finish its check`, String.raw`This PR has waited \d+ min for its check without finishing \(killed by restarts \d+ times\)\. The merge line is stuck behind it\.`),
    whole('local-verify: local-floor-held', 'configured floor is local: eligible heads project pending until the local verifier can vouch; the Actions mirror is never used for them'),
    whole(`local-verify: peer-breaker:${X}`, String.raw`The peer verifier ${X} failed \d+ times in a row \(last: [\w-]+\); this machine runs every verify itself for the next \d+ minutes\.`),
    whole(String.raw`local-verify: (?:main-unverified|mirror-pending|flaky:\S+)`, String.raw`\{"[^\n]*\}`),
    whole(`Heads-up on the "[^"\\n]{1,200}" session`, String.raw`It hasn't shown visible progress in a while \(no forward progress for \d+ min \(transcript static \+ no CPU \+ no prompt change\) — may be faking work\), so it might be stuck — but it's still running\. I checked its liveness and progress signals and will keep the recovery loop\. Liveness and transcript probes completed; diagnosis is waiting for the recovery authority\.`),
  ]],
  ['health-check', [NOT_RUNNING,
    exactly(String.raw`(${REASON} on [^\n]{1,80})\n\1: seen since [\dT:.Z-]+; owned by (?:the (?:subsystem that reported it \([^\n()]+\)|provider circuit breakers and the failure swap|disk steward)|no owner)`),
    whole(String.raw`Health Check on \S+: ${REASON}(?:, ${REASON})*(?:\. Details: \S+|; details on the Jobs tab\.)`)]],
]);
/** Programs that carry the thing they watch in their name. */
const FAMILIES: ReadonlyArray<readonly [RegExp, Report[]]> = [
  [/^self-heal-gate:/, [whole('Feedback defaults self-heal needs attention', String.raw`Feedback-defaults self-heal: [\w-]+`)]],
  [/^degraded-tmux:/, [whole(`Slow terminal server on "${X}"`, String.raw`The shared terminal server has been slow to respond — sessions may feel sluggish\. I am checking responsiveness and recovery options\.`)]],
  [/^a2a-redelivery:/, [whole(String.raw`Agent \S+ is dark: \d+ message\(s\) undelivered`, String.raw`\d+ message\(s\) to \S+ \(\S+\) have gone unacknowledged for ~\d+h after \d+ delivery attempts\. The peer may be offline or unreachable — ${upTo("check the relay and the peer's address.")}(?: \(A2A delivery escalation; threads: ${X}\))?`)]],
  [/^ws\d+-pin-persistence$/, [exactly(String.raw`(Topic [^\n]{1,300}(?: placement diverged from its pin|'s pin has waited \d+h unfulfilled))\n\1`)]],
];
/** Reports that reach the feed without a program name of their own. */
const UNNAMED = [whole(String.raw`A task I was running got stuck and wouldn't stop on its own\. I had to force it to close\. I'm picking back up now\.`)];
/** Their free parts are names of sessions, folders and branches ("one-tap-pairing"), which ask nobody anything. */
const WORKTREES = [
  whole('Worktree activity detected after session "[^"\\n]{1,300}" completed:', '', 'UNMERGED WORK:', String.raw`ORPHAN BRANCHES \(no active worktree\):`, String.raw` {2}Branch: \S+`, String.raw` {2}Commits ahead: \d*`,
    String.raw` {2}Files: (?:\S+, )*\S*(?: \(\+\d+${upTo(' more)')})?`, String.raw` {2}\S+`, upTo('  Commits ahead: '), upTo('Action needed: merge or delete these branches to prevent work loss.')),
  whole('Stale worktrees detected:', '', String.raw` {2}\S+(?: —(?: (?:\?|\d+)?${upTo('h old')})?)?`, upTo('Orphan branches:')),
];
/**
 * What another agent writes to this one, and what this one writes to it, as the hub of their conversations files it. The
 * agent reads and answers the letter itself; its words are free, so one that speaks of a person or asks stays on top.
 */
const LETTERS = new Map<string, RegExp[]>([['src/threadline/CollaborationSurfacer.ts', [
  exactly(String.raw`[^\n]{1,80} started a Threadline conversation:\n[^\n]+\n\n\((?:Reply here if you want to weigh in\.|reply in-thread, or say "open this" to give it its own topic)\)`),
  exactly(String.raw`collaboration re-drive — [^\n]{1,80}\nNudged [^\n]{1,80} on CMT-\d+ \([\d?]+/\d+\): [^\n]+`)]]]);
const PERSON = /\b(?:owner|operator|human|person|people|user)(?:s|'s|’s)?\b|\bmust\b|\baction (?:is )?(?:required|needed)\b/i;

const NEVER = new Set(['owner-decision', 'pairing-outcome', 'never-silent-notice', 'message-loss-notice', 'interrupted-work']);
const ASKS = /\bneeds? (?:you|a person)\b|\byour (?:approval|decision|yes|call|check|eyes|phone)\b|\bapprove\b|\bplease\b|\b(?:can|could|would|will) you\b|\?(?=[\s"'”’)*]|$)|\bsign[- ]?in\b|\bsigned out\b|\blog ?in\b|\bpassword\b|\bpasskey\b|\bFace ID\b|\bsecurity\b|\btap\b|\bpayment\b|\bbilling\b|\breply yes\b|\bwant me to\b|\bshould I\b|\b(?:can|may) I\b|\bwould you like\b|\blet me know\b/i;
/** In capitals only: "pin" is also what keeps a conversation on one machine. */
const ASKS_PIN = /\bPIN\b/;

type Row = Pick<QuietNotification, 'category' | 'sourceContext' | 'text'>;
/** Whether a notice is the agent's own work and stands folded. In doubt it is not. */
export function isOwnReport(row: Row): boolean {
  if (NEVER.has(row.category)) return false;
  const text = row.text.replace(/^[^\p{L}\p{N}]+/u, '').trimEnd(), [first, ...further] = text.split('\n');
  const is = (report: Report): boolean => report instanceof RegExp ? report.test(text) : report[0].test(first) && further.every(line => report[1].test(line));
  if (WORKTREES.some(is)) return true;
  const letter = LETTERS.get(row.sourceContext)?.some(is) === true;
  if (letter ? PERSON.test(text) : !UNNAMED.some(is) && !REPORTS.get(row.sourceContext)?.some(is)
    && !FAMILIES.some(([program, reports]) => program.test(row.sourceContext) && reports.some(is))) return false;
  return !ASKS.test(row.text) && !ASKS_PIN.test(row.text);
}
