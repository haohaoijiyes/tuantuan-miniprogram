const REVISION = "9987722462722e55dd76"
const FILES = {"index.html":"sha256-c9L0/ihtR1jgl4HiU7V/4M9NADmL0TdEjw2D+GoPfuk=","manifest.webmanifest":"sha256-y6TqwKAflvysz1jZeTxfDBx3zTR8lJbZbAz4cKaSTpE=","icon-180.png":"sha256-TXAk2zQ4zDGi9e6F7MtwFlJOle97QSmFAUkuZAaqFaU=","icon-192.png":"sha256-tAC3otGH+APV+tQV5+5LilwxSvAEW8zJAtAN0LY3q04=","icon-512.png":"sha256-rjleSF/yqyk1gzxezfnw6Yp1l+rAicuWppDeoGRDGrc=","icon-maskable.png":"sha256-gtzE4CLGJ7JS5piG+yETUIGHblHrwlhbM6pSJVT3kvY="}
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
    })())
  }
})

self.addEventListener('fetch', event => {
  const request = event.request
  if (request.method !== 'GET') return
  const url = new URL(request.url)
  url.search = ''
  url.hash = ''
  // Only the home page (including older ?v= links), manifest and app icons are public assets.
  const key = url.href === scope ? pageURL : url.href
  if (!files.has(key)) return
  event.respondWith((async () => {
    const cache = await caches.open(current)
    const hit = await cache.match(key)
    if (hit) return hit
    return fetch(request)
  })())
})
