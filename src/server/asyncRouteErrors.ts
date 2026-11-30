/**
 * Forward rejected async route handlers to Express's error handling.
 *
 * Express 4 calls a route handler and catches only what it throws
 * synchronously. An `async (req, res) => { … }` handler that throws returns a
 * rejected promise that nothing awaits, so it reaches the process-level
 * `unhandledRejection` handler, whose policy (uncaughtExceptionPolicy.ts) is to
 * crash on anything unknown. One malformed request to any async route could
 * therefore stop the whole server: on 2026-11-29 at 09:11 PT a POST
 * /sessions/spawn with no parsed body did exactly that on the Studio.
 *
 * This patches Express 4's `Layer.prototype.handle_request` once, keeping its
 * existing behavior (skip error handlers, catch synchronous throws) and adding
 * one thing: when the handler returns a promise that rejects, the rejection is
 * passed to `next(err)`, so the app's `errorHandler` answers 500 and the server
 * stays up. It is the approach Express 5 adopted natively and that the
 * `express-async-errors` package uses.
 *
 * It changes no successful path and no handler's own error handling. The
 * process-level crash policy stays in force for errors outside a request.
 */
import { createRequire } from 'node:module';

const require = createRequire(import.meta.url);

type Next = (err?: unknown) => void;
type Handler = (req: unknown, res: unknown, next: Next) => unknown;
interface LayerLike { handle: Handler & { length: number } }
interface LayerCtor { prototype: { handle_request: (this: LayerLike, req: unknown, res: unknown, next: Next) => unknown } }

const PATCHED = Symbol.for('instar.asyncRouteErrors.patched');

/** A rejection with no reason still has to reach the error handler: `next()` with
 *  no argument would continue routing as if nothing had gone wrong. */
export function asRouteError(reason: unknown): unknown {
  return reason === undefined || reason === null ? new Error('Async route handler rejected without a reason') : reason;
}

/** The patched `handle_request`. Exported for the unit test. */
export function handleRequestForwardingRejections(this: LayerLike, req: unknown, res: unknown, next: Next): void {
  const fn = this.handle;
  if (fn.length > 3) {
    // An error-handling middleware: Express skips it on the normal path.
    next();
    return;
  }
  let result: unknown;
  try {
    result = fn(req, res, next);
  } catch (err) {
    next(err);
    return;
  }
  if (result !== null && typeof result === 'object' && typeof (result as { then?: unknown }).then === 'function') {
    (result as PromiseLike<unknown>).then(undefined, (reason: unknown) => next(asRouteError(reason)));
  }
}

/**
 * Install the forwarding on the Express copy this process uses. Idempotent: a
 * second call is a no-op. Returns whether the patch is in place.
 */
export function installAsyncRouteErrorForwarding(layer?: LayerCtor): boolean {
  const Layer = layer ?? (require('express/lib/router/layer.js') as LayerCtor);
  const proto = Layer.prototype as LayerCtor['prototype'] & { [PATCHED]?: true };
  if (proto[PATCHED]) return true;
  proto.handle_request = handleRequestForwardingRejections;
  proto[PATCHED] = true;
  return true;
}
