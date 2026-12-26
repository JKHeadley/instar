/** Both ends use the same closed vocabulary. Never copy a caller's feature string. */
const components = new Set([
  'JobScheduler', 'SessionManager', 'Telegram', 'Slack', 'Threadline', 'TunnelManager',
  'MemoryExporter', 'FeedbackManager', 'GitSync', 'SessionActivitySentinel', 'SystemReviewer',
]);

export function feedbackSummary(title: string) {
  const match = /^\[DEGRADATION\] ([A-Za-z]+)(?:[.: ]|$)/.exec(title);
  const place = match && components.has(match[1]) ? match[1] : 'Instar';
  const kind = title.startsWith('[DOCTOR]') ? '[DOCTOR]' :
    title.startsWith('[DEGRADATION]') ? '[DEGRADATION]' : '[REPORT]';
  return {
    title: kind + ' ' + place,
    description: 'One report recorded locally.',
    agentName: 'automatic',
    os: 'unknown',
  };
}
