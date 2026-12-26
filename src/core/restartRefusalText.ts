import type { RefreshResult } from './SessionRefresh.js';

/**
 * What the person who typed /restart is told when nothing was restarted.
 * `null` means the restart went through. `undefined` is the short time after a
 * server start in which restarts cannot be done yet.
 */
export function restartRefusalText(result: RefreshResult | undefined): string | null {
  if (!result) return 'Not restarted: I am still starting up myself. Please try /restart again in a minute.';
  if (result.ok) return null;
  switch (result.code) {
    case 'rate_limited':
      return 'Not restarted: this session has already been restarted several times in a short while. Please try again in a few minutes.';
    case 'refresh_in_progress':
      return 'Not restarted: another restart or stop of this session is still under way. Please give it a minute.';
    case 'session_not_found':
      return 'Not restarted: this session is not running. Send a message here to start it again.';
    case 'topic_elsewhere':
      return 'Not restarted: this conversation is being handled on another of my machines.';
    case 'superseded':
      return 'Not restarted: a newer session has already taken over this conversation.';
    default:
      return 'The session was not restarted.';
  }
}
