// dashboardEntry supplies the release and integrity list in this script's first line.
const prefix = 'instar-console-page-';
const scopePath = '/dashboard/console/';
const page = scopePath + 'index.html';
const store = prefix + release;
const mount = scopePath + 'saved/' + release;
const absolute = path => new URL(path, self.location.origin).href;

self.addEventListener('install', event => {
  if (!release) return event.waitUntil(self.skipWaiting());
  // addAll commits one batch. A failed integrity check leaves the previous worker active.
  // Wait for its tabs to close normally before switching releases.
  event.waitUntil(caches.open(store).then(cache => cache.addAll(
    Object.entries(files).map(([path, integrity]) => new Request(absolute(path), {
      credentials: 'omit', redirect: 'error', cache: 'no-cache', integrity,
    }))
  )));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if (key.startsWith(prefix) && (!release || key !== store)) await caches.delete(key);
    }
    if (!release) await self.registration.unregister();
  })());
});

// Only the saved document uses these private paths. Relative module imports and CSS
// URLs stay under the same release even after a worker restart or network recovery.
// Leave the document base alone so chat links and browser history keep their meaning.
async function saved(path) {
  const response = await caches.match(absolute(path), { cacheName: store, ignoreVary: true });
  if (!response) throw new Error('Console file unavailable');
  const headers = new Headers(response.headers);
  headers.delete('content-encoding');
  headers.delete('content-length');
  headers.set('cache-control', 'no-store');
  const data = path === page ? (await response.text()).replace(
    /(\bhref(?:=|:\s*)|\bimport\(\s*)(['"])([^'"]+)\2/g,
    (original, before, quote, ref) => {
      const asset = new URL(ref, absolute(page)).pathname;
      return Object.prototype.hasOwnProperty.call(files, asset) ? before + quote + mount + asset + quote : original;
    }) : response.body;
  // A fresh response has no original URL, so imports resolve against the requested path.
  return new Response(data, { headers });
}

async function openPage(request) {
  const network = fetch(request);
  let timer;
  try {
    const answer = await Promise.race([
      network, new Promise(resolve => { timer = setTimeout(() => resolve(null), 5000); }),
    ]);
    // Keep the server's restart page. Booting during a restart can retire saved chats.
    if (answer && ![502, 504].includes(answer.status) &&
        !(answer.status >= 520 && answer.status <= 530)) return answer;
  } catch {
    // @silent-fallback-ok: a failed navigation can use the last complete console.
  } finally {
    clearTimeout(timer);
  }
  return saved(page).catch(() => network); // @silent-fallback-ok: storage refused, preserve the network result.
}

if (release) self.addEventListener('fetch', event => {
  const request = event.request;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin ||
      request.url.split('#', 1)[0].includes('?') || request.headers.has('authorization') || request.headers.has('range')) return;
  if (request.mode === 'navigate') {
    if (url.pathname === scopePath || url.pathname === page) event.respondWith(openPage(request));
    return;
  }
  if (!url.pathname.startsWith(mount + '/')) return;
  const asset = url.pathname.slice(mount.length);
  if (asset !== page && Object.prototype.hasOwnProperty.call(files, asset)) event.respondWith(saved(asset));
});

function safeChat(ref) {
  return typeof ref === 'string' && /^(?:app:[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}|telegram:[1-9]\d{0,15})$/i.test(ref) ? ref : null;
}

if (release) self.addEventListener('push', event => {
  let ref = null;
  try { ref = safeChat(event.data?.json()?.ref); }
  catch { ref = null; } // @silent-fallback-ok — a missing chat opens the list
  event.waitUntil(self.registration.showNotification('Instar', {
    body: ref ? 'You have a new reply.' : 'Open Chats to see your replies.', data: { ref },
  }));
});

if (release) self.addEventListener('notificationclick', event => {
  event.notification.close();
  const ref = safeChat(event.notification.data?.ref);
  const target = absolute(scopePath) + '#/work/chats?alert=1' + (ref ? '&c=' + encodeURIComponent(ref) : '');
  event.waitUntil(self.clients.openWindow(target));
});
