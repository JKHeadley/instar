/** Guidance for an actual empty read, never for unreadable pairing authority. */
export const EMPTY_PAIRING_INSTRUCTION =
  'No verified pairing records were found in the stores that could be read. ' +
  'Check any unavailable machines before reconnecting. Prepare a one-time invitation with ' +
  'threadline_pair action="invite" (or POST /threadline/pairing/invites), then let the owners approve ' +
  'it through Telegram or the dashboard. An old conversation name does not establish a verified connection.';

/** A parseable replacement is not proof that historical grants remain authorized. */
export const UNAVAILABLE_PAIRING_INSTRUCTION =
  'Pairing records are unreadable. Preserve the original file. Before reloading, verify the replacement records’ ' +
  'provenance and current grants and revocations through the existing authority process. ' +
  'A valid file format alone does not authorize restoring a backup.';
