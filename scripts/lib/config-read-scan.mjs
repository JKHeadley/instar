/**
 * config-read-scan.mjs — find every read of a feature switch in a TypeScript file and say what
 * an unset value means there. Spec: docs/specs/gap-fix-ladder-truth.md section 2.1.
 *
 * Used by the commit check (scripts/lint-unladdered-code-default.mjs) and by the registry
 * test that holds each ladder entry's declared `unset` to the code
 * (tests/unit/feature-ladders-unset.test.ts).
 *
 * A read is any access to `<x>.enabled` or `<x>.dryRun`, a `get('<path>', default)` call, an
 * exact declared scalar path (for example `threadline.requiredAck`), or an `enabled` /
 * `dryRun` key in an object literal bound to a name containing DEFAULT. Each read has:
 *   - key:  'enabled' | 'dryRun' | 'exact'
 *   - form: 'opt-in' | 'on-unless-false' | 'practice-unless-false' | 'dev-gate' |
 *           'default-object' | 'default-on' | 'other'
 *   - path: the agent-config path it reads, or null when it cannot be traced to the
 *           agent's own config (then the read is "unresolved")
 *
 * Path provenance (why a read counts as the agent's config): the chain must start at
 *   - a `get('<path>', …)` call on something named `liveConfig`;
 *   - one of CONFIG_PROPERTY_ROOTS (`this.config`, `ctx.config`, …), whose declarations a
 *     test checks still type `config` as the agent config;
 *   - an identifier named `config` or `projectConfig` declared in the same file with the
 *     agent-config type (`InstarConfig`, `ReturnType<typeof loadConfig>`) or a `loadConfig(…)`
 *     or property-root initializer;
 *   - or a local bound in the same function to one of the above.
 * and its first segment must be a top-level agent-config key (or a key declared in the type
 * literal of a cast applied to the root, which is how untyped keys are read).
 */

import ts from 'typescript';

/** Property roots whose `config` is the agent config. Checked by a test. */
export const CONFIG_PROPERTY_ROOTS = [
  { object: 'this', property: 'config' },
  { object: 'this', property: 'projectConfig' },
  { object: 'ctx', property: 'config' },
  { object: 'routeCtx', property: 'config' },
  { object: 'options', property: 'config' },
  { object: 'deps', property: 'config', call: true },
];

const AGENT_CONFIG_TYPE_RE = /\bInstarConfig\b|ReturnType<\s*typeof\s+loadConfig\s*>/;

function unwrap(node) {
  let n = node;
  for (;;) {
    if (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)
      || ts.isTypeAssertionExpression(n) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(n))) n = n.expression;
    else return n;
  }
}

/** Walk up through wrappers that do not change the value. */
function valueParent(node) {
  let n = node;
  let p = n.parent;
  while (p && (ts.isParenthesizedExpression(p) || ts.isAsExpression(p) || ts.isNonNullExpression(p)
    || ts.isTypeAssertionExpression(p) || (ts.isSatisfiesExpression && ts.isSatisfiesExpression(p)))) {
    n = p; p = n.parent;
  }
  return { node: n, parent: p };
}

function isBool(node, value) {
  const u = unwrap(node);
  return value ? u.kind === ts.SyntaxKind.TrueKeyword : u.kind === ts.SyntaxKind.FalseKeyword;
}

function isCallNamed(node, name) {
  if (!ts.isCallExpression(node)) return false;
  const c = unwrap(node.expression);
  return (ts.isIdentifier(c) && c.text === name) || (ts.isPropertyAccessExpression(c) && c.name.text === name);
}

/** The literal text of a `get('<path>', …)` call on something named liveConfig, else null. */
function liveConfigGetPath(call) {
  if (!ts.isCallExpression(call)) return null;
  const callee = unwrap(call.expression);
  if (!ts.isPropertyAccessExpression(callee) || callee.name.text !== 'get') return null;
  const recv = unwrap(callee.expression);
  const recvName = ts.isIdentifier(recv) ? recv.text : ts.isPropertyAccessExpression(recv) ? recv.name.text : null;
  if (recvName !== 'liveConfig') return null;
  const arg = call.arguments[0];
  return arg && ts.isStringLiteralLike(arg) ? arg.text : null;
}

function enclosingScope(node) {
  let n = node.parent;
  while (n && !ts.isFunctionLike(n) && !ts.isSourceFile(n)) n = n.parent;
  return n;
}

/** Declarations per scope (a function or the file), built once per scope. */
const scopeIndex = new WeakMap();

function declarationsOf(scope) {
  let idx = scopeIndex.get(scope);
  if (idx) return idx;
  idx = new Map();
  const visit = (n) => {
    if ((ts.isVariableDeclaration(n) || ts.isParameter(n)) && ts.isIdentifier(n.name) && !idx.has(n.name.text)) idx.set(n.name.text, n);
    // Nested functions keep their own locals.
    if (n !== scope && ts.isFunctionLike(n)) return;
    ts.forEachChild(n, visit);
  };
  if (ts.isFunctionLike(scope)) scope.parameters?.forEach(visit);
  ts.forEachChild(scope, visit);
  scopeIndex.set(scope, idx);
  return idx;
}

/** Find a declaration named `name` visible from `node` (same function first, then outward). */
function findDeclaration(node, name) {
  let scope = enclosingScope(node);
  while (scope) {
    const found = declarationsOf(scope).get(name);
    if (found) return found;
    if (ts.isSourceFile(scope)) return null;
    scope = enclosingScope(scope);
  }
  return null;
}

function isPropertyRoot(expr) {
  const e = unwrap(expr);
  for (const r of CONFIG_PROPERTY_ROOTS) {
    let target = e;
    if (r.call) { if (!ts.isCallExpression(e)) continue; target = unwrap(e.expression); }
    if (!ts.isPropertyAccessExpression(target) || target.name.text !== r.property) continue;
    const obj = unwrap(target.expression);
    if (r.object === 'this' ? obj.kind === ts.SyntaxKind.ThisKeyword : (ts.isIdentifier(obj) && obj.text === r.object)) return true;
  }
  return false;
}

/** Keys a cast's type literal declares, when the cast sits directly on a config root. */
function castKeys(node) {
  const keys = new Set();
  let n = node;
  while (ts.isParenthesizedExpression(n) || ts.isAsExpression(n) || ts.isNonNullExpression(n)) {
    if (ts.isAsExpression(n) && ts.isTypeLiteralNode(n.type)) {
      for (const m of n.type.members) if (m.name && (ts.isIdentifier(m.name) || ts.isStringLiteral(m.name))) keys.add(m.name.text);
    }
    n = n.expression;
  }
  return keys;
}

/**
 * Resolve a member chain to [rootOk, segments, castKeys]. `depth` bounds local-alias following.
 */
function resolveChain(expr, depth = 0) {
  const segs = [];
  let n = expr;
  for (;;) {
    const u = unwrap(n);
    if (isPropertyRoot(u)) return { ok: true, segs: segs.reverse(), cast: castKeys(n) };
    const getPath = liveConfigGetPath(u);
    if (getPath !== null) return { ok: true, segs: [...getPath.split('.'), ...segs.reverse()], cast: new Set(), literal: true };
    if (ts.isPropertyAccessExpression(u)) { segs.push(u.name.text); n = u.expression; continue; }
    if (ts.isElementAccessExpression(u) && ts.isStringLiteralLike(u.argumentExpression)) { segs.push(u.argumentExpression.text); n = u.expression; continue; }
    if (ts.isIdentifier(u)) {
      const cast = castKeys(n);
      const decl = findDeclaration(u, u.text);
      if (!decl || depth > 4) return { ok: false, segs: [] };
      const typeText = decl.type ? decl.type.getText() : '';
      if ((u.text === 'config' || u.text === 'projectConfig') && AGENT_CONFIG_TYPE_RE.test(typeText)) return { ok: true, segs: segs.reverse(), cast };
      let init = decl.initializer;
      if (!init) return { ok: false, segs: [] };
      // `const c = <chain> ?? {}` / `|| {}`: the chain is what it reads.
      init = unwrap(init);
      while (ts.isBinaryExpression(init) && (init.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken || init.operatorToken.kind === ts.SyntaxKind.BarBarToken)) init = unwrap(init.left);
      if ((u.text === 'config' || u.text === 'projectConfig') && isCallNamed(init, 'loadConfig')) return { ok: true, segs: segs.reverse(), cast };
      const inner = resolveChain(init, depth + 1);
      if (!inner.ok) return { ok: false, segs: [] };
      return { ok: true, segs: [...inner.segs, ...segs.reverse()], cast: new Set([...inner.cast, ...cast]), literal: inner.literal };
    }
    return { ok: false, segs: [] };
  }
}

/** True when `node` sits anywhere inside the first argument of a resolveDevAgentGate call. */
function insideGateArg(node) {
  let n = node;
  while (n.parent && !ts.isFunctionLike(n.parent) && !ts.isStatement(n.parent)) {
    const p = n.parent;
    if (ts.isCallExpression(p) && isCallNamed(p, 'resolveDevAgentGate')) return p.arguments[0] === n;
    n = p;
  }
  return false;
}

function classify(node, key) {
  const { node: self, parent } = valueParent(node);
  if (!parent) return 'other';
  if (key !== 'dryRun' && insideGateArg(self)) return 'dev-gate';
  // Passed to the gate, directly or as the left side of a `??` that is.
  let gateArg = self;
  let gp = parent;
  while (gp && ts.isBinaryExpression(gp) && gp.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken) { gateArg = gp; gp = valueParent(gp).parent; }
  if (gp && ts.isCallExpression(gp) && isCallNamed(gp, 'resolveDevAgentGate') && gp.arguments[0] && unwrap(gp.arguments[0]) === unwrap(gateArg)) return 'dev-gate';
  // Inside a `??` chain with no boolean fallback, the chain's own use decides (`(a.x ?? b.x) !== false`).
  if (ts.isBinaryExpression(parent) && parent.operatorToken.kind === ts.SyntaxKind.QuestionQuestionToken
    && !isBool(parent.right, true) && !isBool(parent.right, false)) {
    return classify(parent, key);
  }
  if (ts.isBinaryExpression(parent)) {
    const op = parent.operatorToken.kind;
    const other = parent.left === self ? parent.right : parent.left;
    const eq = op === ts.SyntaxKind.EqualsEqualsEqualsToken || op === ts.SyntaxKind.EqualsEqualsToken;
    const ne = op === ts.SyntaxKind.ExclamationEqualsEqualsToken || op === ts.SyntaxKind.ExclamationEqualsToken;
    if (key === 'dryRun') {
      if ((ne && isBool(other, false)) || (eq && isBool(other, false))) return 'practice-unless-false';
      if (op === ts.SyntaxKind.QuestionQuestionToken && parent.left === self && isBool(other, true)) return 'practice-unless-false';
      return 'other';
    }
    if ((eq || ne) && isBool(other, true)) return 'opt-in';
    if ((eq || ne) && isBool(other, false)) return 'on-unless-false';
    if (op === ts.SyntaxKind.QuestionQuestionToken && parent.left === self) {
      if (isBool(other, false)) return 'opt-in';
      if (isBool(other, true)) return 'on-unless-false';
      return 'other';
    }
    if (op === ts.SyntaxKind.BarBarToken && parent.left === self) return isBool(other, false) ? 'opt-in' : 'other';
    if (op === ts.SyntaxKind.AmpersandAmpersandToken) return 'opt-in';
    return 'other';
  }
  if (key === 'dryRun') return 'other';
  if (ts.isPrefixUnaryExpression(parent) && parent.operator === ts.SyntaxKind.ExclamationToken) return 'opt-in';
  if ((ts.isIfStatement(parent) || ts.isWhileStatement(parent)) && parent.expression === self) return 'opt-in';
  if (ts.isConditionalExpression(parent) && parent.condition === self) return 'opt-in';
  return 'other';
}

function classifyGetDefault(call, key) {
  const d = call.arguments[1];
  if (!d) return 'other';
  if (key === 'dryRun') return isBool(d, true) ? 'practice-unless-false' : 'other';
  if (isBool(d, false)) return 'opt-in';
  if (isBool(d, true)) return 'on-unless-false';
  return 'other';
}

function lineOf(sf, pos) { return sf.getLineAndCharacterOfPosition(pos).line + 1; }

function exprText(node) { return node.getText().replace(/\s+/g, ' ').slice(0, 200); }

/**
 * Scan one file.
 * @param {string} fileName
 * @param {string} text
 * @param {{ topLevelKeys: Set<string>, exactPaths?: Set<string> }} ctx
 * @returns {Array<{key:string, form:string, path:string|null, line:number, endLine:number, expr:string}>}
 */
export function scanSource(fileName, text, ctx) {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out = [];
  const exact = ctx.exactPaths ?? new Set();
  const finish = (node, key, form, resolved) => {
    let path = null;
    if (resolved && resolved.ok && resolved.segs.length) {
      const first = resolved.segs[0];
      if (resolved.literal || ctx.topLevelKeys.has(first) || resolved.cast?.has(first)) path = resolved.segs.join('.');
    }
    const { node: top, parent } = valueParent(node);
    const shown = parent && (ts.isBinaryExpression(parent) || ts.isPrefixUnaryExpression(parent) || ts.isCallExpression(parent)) ? parent : top;
    out.push({ key, form, path, line: lineOf(sf, shown.getStart(sf)), endLine: lineOf(sf, shown.getEnd()), expr: exprText(shown) });
  };
  const visit = (node) => {
    if (ts.isPropertyAccessExpression(node) && (node.name.text === 'enabled' || node.name.text === 'dryRun')) {
      const key = node.name.text;
      const r = resolveChain(node);
      finish(node, key, classify(node, key), r);
    } else if (ts.isPropertyAccessExpression(node) && exact.size
      // Only the end of a chain is a read of the switch itself; `a.block.child` reads `child`, not `block`.
      && !(ts.isPropertyAccessExpression(valueParent(node).parent) && valueParent(node).parent.expression === valueParent(node).node)) {
      const r = resolveChain(node);
      if (r.ok && exact.has(r.segs.join('.'))) finish(node, 'exact', classify(node, 'enabled'), r);
    } else if (ts.isCallExpression(node)) {
      const p = liveConfigGetPath(node);
      if (p !== null) {
        const key = p.endsWith('.enabled') ? 'enabled' : p.endsWith('.dryRun') ? 'dryRun' : exact.has(p) ? 'exact' : null;
        if (key) {
          const form = classifyGetDefault(node, key === 'exact' ? 'enabled' : key);
          // A get whose default is not a boolean is judged by how its value is used.
          const used = form === 'other' ? classify(node, key === 'dryRun' ? 'dryRun' : 'enabled') : form;
          out.push({ key, form: used, path: p, line: lineOf(sf, node.getStart(sf)), endLine: lineOf(sf, node.getEnd()), expr: exprText(node) });
        }
      }
    } else if (ts.isPropertyAssignment(node) && node.name && ts.isIdentifier(node.name) && (node.name.text === 'enabled' || node.name.text === 'dryRun')) {
      // An `enabled` / `dryRun` key in an object literal bound to a DEFAULT name.
      let n = node.parent;
      let binding = null;
      while (n && !ts.isSourceFile(n)) {
        if (ts.isVariableDeclaration(n) && ts.isIdentifier(n.name)) { binding = n.name.text; break; }
        if (ts.isPropertyDeclaration(n) && n.name && ts.isIdentifier(n.name)) { binding = n.name.text; break; }
        if (ts.isFunctionLike(n)) break;
        n = n.parent;
      }
      if (binding && /DEFAULT/i.test(binding)) {
        const key = node.name.text;
        const off = key === 'enabled' ? isBool(node.initializer, false) : isBool(node.initializer, true);
        const on = key === 'enabled' && isBool(node.initializer, true);
        if (off || on) out.push({ key, form: off ? 'default-object' : 'default-on', path: null, line: lineOf(sf, node.getStart(sf)), endLine: lineOf(sf, node.getEnd()), expr: exprText(node) });
      }
    } else if (ts.isBindingElement(node) && node.initializer && ts.isIdentifier(node.name) && node.name.text === 'enabled' && isBool(node.initializer, false)) {
      out.push({ key: 'enabled', form: 'opt-in', path: null, line: lineOf(sf, node.getStart(sf)), endLine: lineOf(sf, node.getEnd()), expr: exprText(node) });
    }
    ts.forEachChild(node, visit);
  };
  visit(sf);
  return out;
}

/** Paths ending in `.enabled` / `.dryRun` that object literals in a file set, by nesting. For ConfigDefaults. */
export function literalKeyPaths(fileName, text) {
  const sf = ts.createSourceFile(fileName, text, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const out = new Set();
  const walk = (node, prefix) => {
    if (ts.isObjectLiteralExpression(node)) {
      for (const prop of node.properties) {
        if (!ts.isPropertyAssignment(prop) || !prop.name) continue;
        const name = ts.isIdentifier(prop.name) || ts.isStringLiteral(prop.name) ? prop.name.text : null;
        if (!name) continue;
        const p = prefix ? `${prefix}.${name}` : name;
        if (name === 'enabled' || name === 'dryRun') out.add(p);
        walk(prop.initializer, p);
      }
      return;
    }
    ts.forEachChild(node, (c) => walk(c, prefix));
  };
  walk(sf, '');
  return out;
}

/** Strip a trailing `.enabled` / `.dryRun`, as maturationUniverse does. */
export function stripSwitch(p) {
  return p.replace(/\.(enabled|dryRun)$/, '');
}

/** The `configPath` literals of src/core/devGatedFeatures.ts, stripped. */
export function devGatedPaths(text) {
  const out = new Set();
  for (const m of text.matchAll(/configPath:\s*['"]([^'"]+)['"]/g)) out.add(stripSwitch(m[1]));
  return out;
}

/** Top-level keys of the agent config: InstarConfig's properties in src/core/types.ts. */
export function instarConfigKeys(typesText) {
  const sf = ts.createSourceFile('types.ts', typesText, ts.ScriptTarget.Latest, true, ts.ScriptKind.TS);
  const keys = new Set();
  ts.forEachChild(sf, (n) => {
    if (ts.isInterfaceDeclaration(n) && n.name.text === 'InstarConfig') {
      for (const m of n.members) if (m.name && (ts.isIdentifier(m.name) || ts.isStringLiteral(m.name))) keys.add(m.name.text);
    }
  });
  return keys;
}
