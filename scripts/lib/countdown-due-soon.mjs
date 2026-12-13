/**
 * Countdowns that are still open but expire within `days` days of `today`.
 *
 * lint-documented-only-countdown fails every commit the day a countdown date
 * passes, with no warning before; on 27 Nov 2026 one such date stopped every
 * commit for two hours. This lets the check warn a week ahead without changing
 * when it fails. Dates are YYYY-MM-DD strings compared in UTC, like the check.
 *
 * @param {{deadline: string}[]} items
 * @param {string} today YYYY-MM-DD (UTC)
 * @param {number} [days=7]
 */
export function dueWithin(items, today, days = 7) {
  const start = Date.parse(`${today}T00:00:00Z`);
  if (Number.isNaN(start)) return [];
  const last = new Date(start + days * 86_400_000).toISOString().slice(0, 10);
  return items
    .filter((c) => !Number.isNaN(Date.parse(c.deadline)) && c.deadline >= today && c.deadline <= last)
    .sort((a, b) => a.deadline.localeCompare(b.deadline));
}

/** One plain line naming each date and how many countdowns expire on it, or '' when none. */
export function dueSoonLine(due, today) {
  if (due.length === 0) return '';
  const byDate = new Map();
  for (const c of due) byDate.set(c.deadline, (byDate.get(c.deadline) ?? 0) + 1);
  const dates = [...byDate].map(([d, n]) => `${d} (${n})`).join(', ');
  return (
    `⚠ lint-documented-only-countdown: ${due.length} countdown(s) expire within 7 days of ${today}: ${dates}. ` +
    `On the day after each date this check fails every commit and pull request; close or re-date them before then.`
  );
}
