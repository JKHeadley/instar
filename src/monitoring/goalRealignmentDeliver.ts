/**
 * Live delivery for goal realignment (kept out of server.ts so its branches do
 * not add to the server's large wiring function).
 *
 * A drifting or diverged verdict becomes a note injected into the run's OWN
 * live session. It never messages a person, raises Attention, or touches
 * planner or state files. A missing or dead session just skips the note.
 */
import type { AlignmentVerdictRecord } from './GoalRealignment.js';

export interface GoalRealignmentDeliverDeps {
  getSessionForTopic: (topicId: number) => string | null;
  isSessionAlive: (sessionName: string) => boolean;
  injectMessage: (sessionName: string, text: string, opts: { firstParty: { source: string } }) => unknown;
}

export function goalRealignmentNote(record: AlignmentVerdictRecord, unaddressed: string[]): string {
  const list = unaddressed.length ? `\nPriorities that look unaddressed:\n${unaddressed.map((p) => `- ${p}`).join('\n')}` : '';
  return `[goal-realignment] An automatic check thinks this run is ${record.verdict} from what the operator asked for `
    + `(confidence ${record.confidence}). Reason: ${record.reason}${list}\n`
    + 'Re-read your goal against this. If you are on track, carry on. Do not message the operator about this note.';
}

export function createGoalRealignmentDeliver(deps: GoalRealignmentDeliverDeps) {
  return (record: AlignmentVerdictRecord, unaddressed: string[]): boolean => {
    const name = deps.getSessionForTopic(record.topicId);
    if (!name || !deps.isSessionAlive(name)) return false;
    deps.injectMessage(name, goalRealignmentNote(record, unaddressed), { firstParty: { source: 'goal-realignment' } });
    return true;
  };
}
