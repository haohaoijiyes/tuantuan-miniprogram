const REVISION = "a0102f02f1f867ff10bb"
const FILES = {"index.html":"sha256-RUB0ksoEMgThFhf7os0L1TNXHIHky3PooCOdsDJWAcc=","manifest.webmanifest":"sha256-y6TqwKAflvysz1jZeTxfDBx3zTR8lJbZbAz4cKaSTpE=","icon-180.png":"sha256-TXAk2zQ4zDGi9e6F7MtwFlJOle97QSmFAUkuZAaqFaU=","icon-192.png":"sha256-tAC3otGH+APV+tQV5+5LilwxSvAEW8zJAtAN0LY3q04=","icon-512.png":"sha256-rjleSF/yqyk1gzxezfnw6Yp1l+rAicuWppDeoGRDGrc=","icon-maskable.png":"sha256-gtzE4CLGJ7JS5piG+yETUIGHblHrwlhbM6pSJVT3kvY="}
// The builder prepends REVISION and FILES (relative file names and their SRI hashes).
const scope = self.registration.scope
const prefix = 'tuantuan-pwa:' + scope + ':'
const current = prefix + REVISION
const pageURL = new URL('index.html', scope).href
const files = new Map(Object.entries(FILES).map(([name, hash]) => [new URL(name, scope).href, hash]))

let repair
async function populate() {
  // Do not make a partial deployment active, or cache redirects / GitHub error pages.
  const responses = await Promise.all(Array.from(files, async ([url, integrity]) => {
    const response = await fetch(url + '?build=' + REVISION, {
      credentials: 'omit', cache: 'no-store', redirect: 'error', integrity,
    })
    if (!response.ok) throw Error('Resource unavailable')
    return [url, response]
  }))
  const cache = await caches.open(current)
  await Promise.all(responses.map(([url, response]) => cache.put(url, response)))
}

self.addEventListener('install', event => event.waitUntil(populate()))

self.addEventListener('activate', event => event.waitUntil((async () => {
  const keys = await caches.keys()
  await Promise.all(keys.filter(key => key.startsWith(prefix) && key !== current).map(key => caches.delete(key)))
  await self.clients.claim()
})()))

self.addEventListener('message', event => {
  if (event.data === 'APPLY') event.waitUntil(self.skipWaiting())
  if (event.data === 'STATUS' && event.ports[0]) {
    event.waitUntil((async () => {
      const cache = await caches.open(current)
      const keys = new Set((await cache.keys()).map(request => request.url))
      const ready = Array.from(files.keys()).every(url => keys.has(url))
      if (ready) return event.ports[0].postMessage(true)
      // Some browsers evict Cache Storage while leaving an active registration behind.
      // Only a complete, matching copy of this version may restore the offline indicator.
      if (!repair) repair = populate().then(() => true, () => false).finally(() => { repair = null })
      event.ports[0].postMessage(await repair)
    })().catch(() => event.ports[0].postMessage(false)))
  }
})

// A suspended or unavailable cache must not block an online home-screen launch.
async function cached(key) {
  let timer
  try {
    return await Promise.race([
      caches.open(current).then(cache => cache.match(key)),
      new Promise(resolve => { timer = setTimeout(resolve, 3000) }),
    ])
  } catch {
    return undefined
  } finally {
    clearTimeout(timer)
  }
}

function retryPage() {
  return new Response(`<!doctype html><html lang="zh-CN"><meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1, minimum-scale=1, maximum-scale=1, user-scalable=no">
    <title>团团小屋 · 重新连接</title>
    <body style="background:#fff8ef;color:#613b2d;text-align:center;padding:20vh 24px;line-height:1.7">
    <h2>暂时打不开团团小屋</h2>
    <p>请联网后重试。操作不会清除存档，请保留桌面图标和网站数据。</p>
    <a href="./" style="display:inline-block;background:#ffcf85;color:#61321e;padding:10px 24px;border-radius:32px">重新打开</a>
    </body></html>`, {
    headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' },
    status: 503,
  })
}

async function respond(request, key) {
  const hit = await cached(key)
  if (hit) return hit
  if (key !== pageURL || request.mode !== 'navigate') return fetch(request)
  let timer
  try {
    const response = await Promise.race([
      fetch(request),
      new Promise(resolve => { timer = setTimeout(resolve, 15000) }),
    ])
    return response && response.ok ? response : retryPage()
  } catch {
    return retryPage()
  } finally {
    clearTimeout(timer)
  }
}

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  url.hash = ''
  // Only the home page (including older ?v= links), manifest and app icons are public assets.
  const key = url.href === scope ? pageURL : url.href
  if (!files.has(key)) return
  event.respondWith(respond(request, key))
})
