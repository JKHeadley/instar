// The console strip reads schema 2 (needs-you-owner-source-adapters §1): admitted rows with typed actions, and rows
// kept exactly as today marked legacy with their existing links.
export const needsContractHeaders = Object.freeze({ 'X-Instar-Needs-Contract': 'in-place-v2' });
export const LEGACY_PARSER = 'legacy-v1';

/** A schema 2 row kept exactly as today: drawn as an ordinary row with its own link. */
export function isLegacyRow(row) {
  return !!row && row.legacy === true && row.parser === LEGACY_PARSER;
}

export function readHeaders(path, token) {
  const needs = typeof path === 'string' && path.split('?', 1)[0] === '/needs';
  return { Authorization: `Bearer ${token}`, ...(needs ? needsContractHeaders : {}) };
}

const references = {
  approval: 'requestId',
  'approval-batch': 'disclosureId',
  credential: 'requestId',
};

export function readStrictAction(row) {
  if (!row || row.localAction === false || row.card != null || row.alsoOpens != null) return null;
  const { action } = row;
  if (!action || typeof action !== 'object' || Array.isArray(action)) return null;
  const keys = Object.keys(action);
  if (action.kind === 'instructions') {
    if (keys.length !== 2 || !keys.includes('steps') || !Array.isArray(action.steps)
      || action.steps.length < 1 || action.steps.length > 12
      || action.steps.some(step => typeof step !== 'string' || !step.trim())) return null;
    return { kind: action.kind, steps: action.steps.slice() };
  }
  const field = Object.hasOwn(references, action.kind) ? references[action.kind] : null;
  if (!field || keys.length !== 2 || !keys.includes(field)
    || typeof action[field] !== 'string' || !action[field].trim()) return null;
  return { kind: action.kind, [field]: action[field] };
}

const CARD_ID = /^wc_[0-9a-f]{16}$/;
const CARD_APPROVAL = /^card:(wc_[0-9a-f]{16}):approve:[0-9a-f]{64}$/;

/**
 * A Work Board approval or answer row this device cannot sign in place (needs-you-owner-source-adapters §6): the card's
 * own page, where the board's tap screen shows the whole card and takes the same approve or answer. Only when the row's
 * `cardRead` names that same card (appendix: checked, never followed as an address). Null for every other row.
 */
export function cardPageFor(row) {
  if (!row || row.source !== 'workBoard' || !row.action || typeof row.action !== 'object') return null;
  const a = row.action;
  const id = a.kind === 'answer' && typeof a.cardId === 'string' && CARD_ID.test(a.cardId) ? a.cardId
    : a.kind === 'approval' && typeof a.requestId === 'string' ? (CARD_APPROVAL.exec(a.requestId) || [])[1] || null : null;
  if (!id || !row.detail || row.detail.cardRead !== `/work-board/cards/${id}`) return null;
  return `#/work/board?card=${encodeURIComponent(id)}`;
}

/**
 * The words that let the owner match a sign-in prompt on their phone to this row (needs-you-owner-source-adapters §7):
 * "<account> on <machine>", quoted from the row's typed detail. Null for every other row or a detail without both names.
 */
export function signInMatchLine(row) {
  if (!row || row.presentation !== 'subscription-signin-phone' || !row.detail || typeof row.detail !== 'object') return null;
  const { account, machine } = row.detail;
  if (typeof account !== 'string' || !account.trim() || typeof machine !== 'string' || !machine.trim()) return null;
  return `${account.trim()} on ${machine.trim()}`;
}

/**
 * Rows the strip can draw: legacy rows, in-place rows this device can finish, and card rows it cannot sign, drawn as a
 * link to the card's own page. Nothing that reaches the list is reduced to a count here when its card can be opened.
 */
export function drawableStrictRows(rows, adapters = {}) {
  const out = [];
  for (const row of rows) {
    if (isLegacyRow(row) || canRenderStrictAction(row, adapters)) { out.push(row); continue; }
    const href = cardPageFor(row);
    if (href) out.push({ ...row, legacy: true, parser: LEGACY_PARSER, action: { kind: 'href', href } });
  }
  return out;
}

export function canRenderStrictAction(row, adapters = {}) {
  const action = readStrictAction(row);
  return !!action && (action.kind === 'instructions' || typeof adapters[action.kind] === 'function');
}

// No strict row or detail is drawn unless it has one supported in-place action.
export function createStrictAction(row, adapters, doc = document) {
  const action = readStrictAction(row);
  if (!action) return null;
  if (action.kind === 'instructions') {
    const list = doc.createElement('ol');
    list.className = 'needs-instructions';
    for (const step of action.steps) {
      const item = doc.createElement('li');
      item.textContent = step;
      list.append(item);
    }
    return list;
  }
  const invoke = adapters[action.kind];
  if (typeof invoke !== 'function') return null;
  const button = doc.createElement('button');
  button.type = 'button';
  button.className = 'link-btn needs-consent';
  button.textContent = action.kind === 'credential' ? 'Enter credential' : 'Review approval';
  button.addEventListener('click', () => invoke(action[references[action.kind]], button));
  return button;
}
