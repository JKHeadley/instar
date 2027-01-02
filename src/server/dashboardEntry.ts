/**
 * The dashboard's front door and the pairing code page
 * (docs/specs/dashboard-console-default-and-pair-page.md §3.1, §3.2, §3.5).
 *
 * Shared by AgentServer and the integration tests, so the tested routes are the shipped routes.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import type { Application, Request, Response } from 'express';
import { dashboardCacheControl } from './middleware.js';

import { CONSOLE_PATH, LEGACY_PATH, PAIR_PAGE_PATH } from './dashboardPaths.js';
export { CONSOLE_PATH, LEGACY_PATH, PAIR_PAGE_PATH, codePageUrlForDevice, codePageUrlForOrigin } from './dashboardPaths.js';

/**
 * The pairing page's policy: only its own files run, nothing inline, nothing third-party, no
 * framing, no form posts. Set by the page's own handlers (never by path matching in middleware),
 * replacing the loose dashboard policy the middleware already wrote.
 */
export const PAIR_PAGE_CSP = "default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self'; connect-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'";

/** The page's files, by the path they are served at. Nothing else in the folder is served. */
const PAIR_FILES: Record<string, { file: string; type: string }> = {
  [PAIR_PAGE_PATH]: { file: 'pair.html', type: 'html' },
  '/dashboard/pair.js': { file: 'pair.js', type: 'application/javascript' },
  '/dashboard/pair-model.js': { file: 'pair-model.js', type: 'application/javascript' },
  '/dashboard/pair.css': { file: 'pair.css', type: 'text/css' },
  // A recommended service's confirm page: the same strict policy, because a PIN is typed here.
  '/dashboard/service-yes': { file: 'service-yes.html', type: 'html' },
  '/dashboard/service-yes.js': { file: 'service-yes.js', type: 'application/javascript' },
};

/**
 * Where a request for `/dashboard` goes. Any query string → the legacy page with the same query
 * (every existing `?tab=` deep link keeps opening the tab it names); none → the console.
 */
export function dashboardEntryTarget(originalUrl: string): string {
  const q = originalUrl.indexOf('?');
  if (q < 0 || q === originalUrl.length - 1) return CONSOLE_PATH;
  return LEGACY_PATH + originalUrl.slice(q);
}

// The worker must change with the files it protects. Hash the shipped bytes once
// on the first worker request, off the normal dashboard navigation path.
const consoleFiles = [
  'console/accounts-model.js',
  'console/accounts.js',
  'console/agent-health-note.js',
  'console/agents-model.js',
  'console/agents.js',
  'console/allowed-model.js',
  'console/allowed.js',
  'console/auto-repair-model.js',
  'console/browser-device.js',
  'console/chat-message-actions.js',
  'console/chat-outbox.js',
  'console/chat-pictures.js',
  'console/chat-search.js',
  'console/chats-model.js',
  'console/chats.js',
  'console/console.css',
  'console/console.js',
  'console/context-model.js',
  'console/context.js',
  'console/conversation-corrections.js',
  'console/conversation-effort-actions.js',
  'console/conversation-erasure.js',
  'console/conversation-machines.js',
  'console/conversation-pending.js',
  'console/conversation-session.js',
  'console/conversation-source-cards.js',
  'console/conversation-suggestions.js',
  'console/conversation-write-continuity.js',
  'console/conversations-model.js',
  'console/conversations.js',
  'console/costs-model.js',
  'console/costs.js',
  'console/credential-shape.js',
  'console/development-model.js',
  'console/development.js',
  'console/display-identity.js',
  'console/documents.js',
  'console/files-model.js',
  'console/files.js',
  'console/fleet-usage.js',
  'console/fonts/inter-latin-wght-normal.woff2',
  'console/fonts/jetbrains-mono-latin-wght-normal.woff2',
  'console/health-model.js',
  'console/health.js',
  'console/home-model.js',
  'console/ideas-model.js',
  'console/ideas.js',
  'console/index.html',
  'console/input-model.js',
  'console/inside-model.js',
  'console/inside.js',
  'console/learned-model.js',
  'console/learned.js',
  'console/linked-dashboard.js',
  'console/machine-care-model.js',
  'console/machine-care.js',
  'console/machines-model.js',
  'console/machines.js',
  'console/make-card.js',
  'console/mandates-model.js',
  'console/mandates.js',
  'console/maturation-board-model.js',
  'console/maturation-board.js',
  'console/measurement-coverage.js',
  'console/measurement-trend.js',
  'console/messages-model.js',
  'console/messages.js',
  'console/nav-model.js',
  'console/need-request.js',
  'console/needs-actions.js',
  'console/needs-link.js',
  'console/needs-model.js',
  'console/needs-strip.js',
  'console/net-state.js',
  'console/notifications.js',
  'console/outbox-runner.js',
  'console/owner-send.js',
  'console/pace-model.js',
  'console/pace.js',
  'console/page-lifecycle.js',
  'console/paste-model.js',
  'console/paste.js',
  'console/plans-model.js',
  'console/plans.js',
  'console/project-metrics-model.js',
  'console/project-metrics.js',
  'console/project-step.js',
  'console/project-requests.js',
  'console/projects-model.js',
  'console/projects.js',
  'console/promise-actions.js',
  'console/promises-model.js',
  'console/promises.js',
  'console/quality-history.js',
  'console/quota-forecast-model.js',
  'console/quota-forecast.js',
  'console/reach-model.js',
  'console/reach.js',
  'console/repos-model.js',
  'console/repos.js',
  'console/saved-chats.js',
  'console/schedule-model.js',
  'console/schedule.js',
  'console/secrets-model.js',
  'console/secrets.js',
  'console/services-model.js',
  'console/sessions-model.js',
  'console/sessions.js',
  'console/signin-progress-model.js',
  'console/ticket-model.js',
  'console/topic-names.js',
  'console/ui.js',
  'console/unreachable-model.js',
  'console/usage-model.js',
  'console/usage.js',
  'console/work-app-link.js',
  'console/work-discovery.js',
  'console/work-model.js',
  'console/work.js',
  'favicon.png',
  'feedback-triage.js',
  'glance.js',
  'logo.png',
  'process-health.js',
  'subscriptions.js',
];

async function consoleWorker(dir: string, enabled: boolean): Promise<string> {
  const source = await fs.promises.readFile(path.join(dir, 'console/offline.js'), 'utf8');
  const files = Object.fromEntries(await Promise.all((enabled ? consoleFiles : []).map(async file => {
    const bytes = await fs.promises.readFile(path.join(dir, file));
    return ['/dashboard/' + file, 'sha256-' + createHash('sha256').update(bytes).digest('base64')];
  })));
  const manifest = JSON.stringify(files);
  const release = enabled ? createHash('sha256').update(manifest).digest('hex') : '';
  return `const release = ${JSON.stringify(release)}, files = ${manifest};\n${source}`;
}

/**
 * `/dashboard` → console (302, never 301 so a revert takes effect), `/dashboard/legacy` → the
 * legacy page. Register before the static `/dashboard` mount.
 */
export function mountDashboardEntryRoutes(app: Application, opts: { dashboardDir: string; offlineConsole?: boolean }): void {
  // Rollback switch. Serve the disabled worker before removing this route.
  const enabled = opts.offlineConsole ?? true;
  let script: Promise<string> | undefined;
  app.get(CONSOLE_PATH + 'offline.js', (_req, res, next) => {
    script ??= consoleWorker(opts.dashboardDir, enabled);
    script.then(source => {
      res.setHeader('Cache-Control', 'no-store');
      res.type('application/javascript').send(source);
    }).catch(error => {
      // @silent-fallback-ok: next hands the error to the ordinary error answer; the next request builds the script again
      script = undefined;
      next(error);
    });
  });
  app.get('/', (req, res, next) => {
    // Express also dispatches HEAD to GET handlers. Only the bare GET opens the dashboard.
    if (req.method !== 'GET' || req.path !== '/') return next();
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, '/dashboard');
  });
  app.get('/dashboard', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.redirect(302, dashboardEntryTarget(req.originalUrl));
  });
  app.get(LEGACY_PATH, (req: Request, res: Response) => {
    // One address for the legacy page: a trailing slash would move relative URLs under
    // /dashboard/legacy/, so it redirects to the bare form (query kept).
    if (req.path.endsWith('/')) {
      const q = req.originalUrl.indexOf('?');
      res.setHeader('Cache-Control', 'no-store');
      res.redirect(302, LEGACY_PATH + (q >= 0 ? req.originalUrl.slice(q) : ''));
      return;
    }
    dashboardCacheControl(res);
    // cacheControl:false so send() does not re-stamp `public, max-age=0` over the no-cache header;
    // etag/lastModified stay on for cheap 304 revalidation.
    res.sendFile(path.join(opts.dashboardDir, 'index.html'), { cacheControl: false, etag: true, lastModified: true });
  });
}

/**
 * The pairing code page. Its files live in `dashboard-pair/`, outside the static `/dashboard`
 * mount, so only these handlers can serve them and every response carries the strict policy.
 * Express matches these paths case-insensitively and with or without one trailing slash; any
 * other spelling reaches the static mount, which has no such file (404).
 */
export function mountPairPage(app: Application, opts: { pairDir: string }): void {
  for (const [route, spec] of Object.entries(PAIR_FILES)) {
    app.get(route, (_req: Request, res: Response) => {
      // All four dashboard headers, set here: the middleware matches '/dashboard' case-sensitively,
      // while this route also answers '/Dashboard/PAIR'.
      res.setHeader('Content-Security-Policy', PAIR_PAGE_CSP);
      res.setHeader('X-Frame-Options', 'DENY');
      res.setHeader('X-Content-Type-Options', 'nosniff');
      res.setHeader('Referrer-Policy', 'no-referrer');
      res.setHeader('Cache-Control', 'no-store');
      res.type(spec.type);
      res.sendFile(path.join(opts.pairDir, spec.file), { cacheControl: false, etag: false, lastModified: false });
    });
  }
}

/** `dashboard-pair/` beside `dashboard/`: package root when installed, repository root in source. */
export function resolvePairDir(): string {
  const thisDir = path.dirname(fileURLToPath(import.meta.url));
  const fromDist = path.resolve(thisDir, '..', '..', 'dashboard-pair');
  const fromSrc = path.resolve(thisDir, '..', '..', '..', 'dashboard-pair');
  if (fs.existsSync(fromDist)) return fromDist;
  if (fs.existsSync(fromSrc)) return fromSrc;
  return fromDist;
}
