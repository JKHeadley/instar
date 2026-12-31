/** The next step in the words of its record. Its own day is added unless the words already name that day; another date in them is no deadline. */
export function stepWords(s, timeZone) {
  const say = (d, zone) => d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: zone });
  // The day where the record was written can differ from the day here: a step due at 11 PM elsewhere.
  const days = s.due ? [say(new Date(s.due), timeZone), say(new Date(`${s.due.slice(0, 10)}T12:00:00`))] : ['no day yet'];
  return `${s.words}${days.some((d) => new RegExp(`\\b${d}\\b`).test(s.words)) ? '' : `, ${days[0]}`}`;
}
