import { slackSyntheticTopicId } from '../memory/topicRowCarrier.js';
import { holdSetupForSession } from '../recommended/setupState.js';
import { stopAutonomousTopic } from './AutonomousSessions.js';
import { activeSlackRefusedHold } from './SlackRefusedHold.js';

export interface SlackConversationStopDeps {
  stateDir: string;
  sessionFor: (routingKey: string) => string | null;
  isAlive: (session: string) => boolean;
  killSession: (session: string) => boolean;
  recordStop: (topicId: number) => void;
  /** The messages of this conversation that wait for a free place, and would start it later. */
  dropWaiting: (routingKey: string) => void;
}

/**
 * A stop written in Slack ends the conversation it was written in (`routingKey`: the channel, or
 * the thread where threads have their own session), as in Telegram and the app. Both ways in use
 * it: a Slack message, and a Slack message sent from the phone app.
 */
export function stopSlackConversation(routingKey: string, d: SlackConversationStopDeps): { session: string | null; stopped: boolean } {
  const topicId = slackSyntheticTopicId(routingKey);
  const named = d.sessionFor(routingKey);
  const session = named && d.isAlive(named) ? named : null;
  // The record comes first: the minute check starts a dead conversation again unless it finds the stop.
  const steps: Array<() => void> = [
    () => d.recordStop(topicId),
    () => { stopAutonomousTopic(d.stateDir, String(topicId)); },
    () => d.dropWaiting(routingKey),
    () => activeSlackRefusedHold()?.dropConversation(routingKey, 'emergency stop'),
    () => { if (named) holdSetupForSession(d.stateDir, named); },
  ];
  for (const step of steps) {
    try { step(); } catch (err) {
      // @silent-fallback-ok: logged; no step may keep the session from being ended
      console.error(`[slack-stop] a step failed: ${err instanceof Error ? err.message : String(err)}`);
    }
  }
  let stopped = false;
  try { stopped = session !== null && d.killSession(session); } catch (err) {
    // @silent-fallback-ok: logged, and the person reads that the session is still running
    console.error(`[slack-stop] the session could not be ended: ${err instanceof Error ? err.message : String(err)}`);
  }
  return { session, stopped };
}
