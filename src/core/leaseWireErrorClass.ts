/**
 * lease-lapse-deferred-role-restart §2.3 — enumerated lease-wire failure classes for the lapse
 * attribution record. Only the class is ever stored, never the raw error text, so no URL, hostname
 * or query string can reach a record that other machines' report readers fetch.
 */
export type LeaseWireErrorClass = 'timeout' | 'refused' | 'tls' | 'http-4xx' | 'http-5xx' | 'unverified' | 'other';

export function classifyLeaseWireError(detail: string): LeaseWireErrorClass {
  const d = detail.toLowerCase();
  if (d.includes('timeout') || d.includes('timed out') || d.includes('aborted')) return 'timeout';
  if (d.includes('econnrefused') || d.includes('refused') || d.includes('ehostunreach') || d.includes('enotfound')) return 'refused';
  if (d.includes('certificate') || d.includes('tls') || d.includes('ssl')) return 'tls';
  const m = /status (\d{3})/.exec(d);
  if (m) return m[1].startsWith('4') ? 'http-4xx' : m[1].startsWith('5') ? 'http-5xx' : 'other';
  if (d.includes('unconfirmed') || d.includes('unverified') || d.includes('signature')) return 'unverified';
  return 'other';
}
