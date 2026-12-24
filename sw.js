/* 数二解答题 · Service Worker
   注意：发布平台对未携带 sharecode 的请求返回 403，
   所以缓存与回落都要保留访问凭证。

   v3.90 关键优化：预缓存从 6.2MB 降到 ~1MB
   - 首屏必需（HTML/CSS/核心JS）→ 预缓存
   - 大文件（MathJax 2MB / mathlive 0.8MB / 词库 1MB / nerdamer / mathjs）
     → 首次真正用到时才缓存，避免打开就白屏
*/
const SELF_URL = new URL(self.location.href);
const SC = SELF_URL.searchParams.get('sharecode') || '';

function withSC(u) {
  if (!SC) return u;
  return u + (u.indexOf('?') >= 0 ? '&' : '?') + 'sharecode=' + encodeURIComponent(SC);
}

const CACHE = 'math2-v3.91.2';

/* 首屏必需：小文件，快速装完 */
const CORE = [
  './',
  './index.html',
  './home.html',
  './home.css',
  './home.js',
  './app.css',
  './web.css',
  './brand.css',
  './tiku.css',
  './bg.js',
  './web.js',
  './brand.js',
  './app.js',
  './deploy-mode.js',
  './clean-url.js',
  './manifest.webmanifest',
  './icon-192.png'
];

/* 大文件：按需缓存（首次访问不下载，用到时才拉） */
const LAZY = [
  './solver.css',
  './solver.js',
  './solver-core.js',
  './solver-kb.js',
  './solver-kb.css',
  './latex2cas.js',
  './math-input.js',
  './math-input.css',
  './problem-parse.js',
  './problem-parse.css',
  './choice-parse.js',
  './ocr.js',
  './ocr.css',
  './ocr-proof.css',
  './tiku.js',
  './english.html',
  './english.css',
  './english.js',
  './vendor/math.js',
  './vendor/nerdamer.js',
  './vendor/mathjax-tex-svg.js',
  './vendor/mathlive/mathlive.min.js',
  './vendor/mathlive/mathlive-fonts.css',
  './vendor/mathlive/mathlive-static.css',
  './vendor/cloud-sdk.js',
  './english/words.json',
  './english/words_more.json',
  './data/math/index.json',
  './data/math/meta.json',
  './data/math/chp.json'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE)
      .then(c => Promise.all(CORE.map(u => c.add(withSC(u)).catch(() => {}))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k.startsWith('math2-v') && k !== CACHE).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

/* 缓存优先（命中就直接用，未命中走网络并回填） */
function cacheFirst(req) {
  return caches.match(req, { ignoreSearch: true }).then(hit => {
    if (hit) return hit;
    return fetch(req).then(r => {
      if (r && r.ok && r.type === 'basic') {
        const copy = r.clone();
        caches.open(CACHE).then(c => c.put(req, copy)).catch(() => {});
      }
      return r;
    });
  });
}

self.addEventListener('fetch', e => {
  const req = e.request;
  // Study modules change together. Never put API calls or study pages in the offline cache.
  if (req.url.startsWith(new URL('study/',self.registration.scope).href)
      || new URL(req.url).origin !== self.location.origin || req.headers.has('authorization')) return;
  if (req.method !== 'GET') return;

  // 页面导航：网络优先；断网/失败回落缓存
  if (req.mode === 'navigate') {
    const url = new URL(req.url);
    const pn = url.pathname.replace(/\/+$/, '');
    const key = /\/home(\.html)?$/.test(pn) ? './home.html'
      : /\/english(\.html)?$/.test(pn) ? './english.html'
      : (/\/(index\.html)?$/.test(pn) ? './index.html' : null);
    e.respondWith(
      fetch(req).then(r => {
        if (!r || !r.ok) throw new Error('bad');
        if (key) {
          const copy = r.clone();
          caches.open(CACHE).then(c => c.put(withSC(key), copy)).catch(() => {});
        }
        return r;
      }).catch(() => {
        if (!key) {
          return new Response('这个页面需要联网打开。', {
            status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          });
        }
        return caches.match(withSC(key), { ignoreSearch: true })
          .then(h => h || caches.match(key, { ignoreSearch: true }))
          .then(h => h || new Response('离线，且尚未缓存内容。请在联网状态下首次打开一次。', {
            status: 200, headers: { 'Content-Type': 'text/plain; charset=utf-8' }
          }));
      })
    );
    return;
  }

  e.respondWith(cacheFirst(req));
});
