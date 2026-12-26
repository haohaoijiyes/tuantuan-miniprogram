// This runs only on the hosted page. The downloadable HTML remains self-contained.
const byId = id => document.getElementById(id)
const sheet = byId('install-sheet')
const menu = byId('install-menu')
const state = byId('offline-state')
const release = byId('release-info')
const apply = byId('apply-release')
const check = byId('check-release')
const installed = matchMedia('(display-mode: standalone)')
let installPrompt, registration, updating = false

function renderInstall() {
  const standalone = installed.matches || navigator.standalone
  menu.textContent = !apply.hidden ? '新版可用' : standalone ? '应用设置' : '添加到桌面'
  menu.classList.toggle('update', !apply.hidden)
  byId('install-title').textContent = standalone ? '团团小屋' : '把团团带到桌面'
  byId('install-steps').hidden = !!standalone
  byId('install-now').hidden = !installPrompt
}

function platform(id) {
  for (const button of sheet.querySelectorAll('[data-platform]')) {
    button.setAttribute('aria-pressed', String(button.dataset.platform === id))
    byId(button.dataset.platform + '-tip').hidden = button.dataset.platform !== id
  }
}
for (const button of sheet.querySelectorAll('[data-platform]')) {
  button.onclick = () => platform(button.dataset.platform)
}
platform(/iPhone|iPad|iPod/.test(navigator.userAgent) ||
  (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1) ? 'ios' : 'android')
menu.onclick = () => {
  renderInstall()
  sheet.showModal()
  sheet.scrollTop = 0
}
byId('go-saves').onclick = () => {
  sheet.close()
  byId('export-save').focus()
  document.querySelector('.backup').scrollIntoView({ block: 'center' })
}
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault()
  installPrompt = event
  renderInstall()
})
window.addEventListener('appinstalled', () => {
  installPrompt = null
  sheet.close()
  renderInstall()
})
byId('install-now').onclick = async () => {
  const promptEvent = installPrompt
  installPrompt = null
  renderInstall()
  try {
    if (promptEvent) await promptEvent.prompt()
  } catch {
    release.textContent = '请用浏览器菜单添加到桌面。'
  }
}
renderInstall()

function offlineStatus(label, detail, ready = false) {
  state.textContent = label
  state.classList.toggle('ready', ready)
  byId('offline-detail').textContent = detail
}
function unready() {
  offlineStatus('离线尚未就绪', '请联网后重试，或换用 Safari、Edge、Chrome 打开。')
}
async function verifyCache() {
  const active = registration?.active
  if (!active || active.state !== 'activated') return
  const channel = new MessageChannel()
  const timer = setTimeout(() => { channel.port1.close(); unready() }, 30000)
  channel.port1.onmessage = ({ data }) => {
    clearTimeout(timer)
    channel.port1.close()
    if (!data) return unready()
    offlineStatus('离线已就绪', '游戏资源已保存在此浏览器，断网也能重新打开。', true)
  }
  active.postMessage('STATUS', [channel.port2])
}
function offerUpdate() {
  apply.hidden = false
  release.textContent = '新版已下载。更新会刷新当前页面，请先保存草稿。'
  renderInstall()
}
function watch(worker) {
  function changed() {
    if (worker.state === 'installed' && registration.active) offerUpdate()
    if (worker.state === 'activated') {
      if (updating) return
      release.textContent = ''
      apply.hidden = true
      renderInstall()
      verifyCache()
    }
    if (worker.state === 'redundant') {
      if (!registration.active) unready()
      if (!registration.waiting) release.textContent = '下载未完成，请稍后联网重试。'
    }
  }
  worker.addEventListener('statechange', changed)
  changed()
}
async function connect() {
  if (!('serviceWorker' in navigator) || !window.isSecureContext) {
    check.hidden = true
    return unready()
  }
  try {
    registration = await navigator.serviceWorker.register('./sw.js', { scope: './', updateViaCache: 'none' })
  } catch {
    // A fully cached launch must still work when an update check is offline.
    registration = await navigator.serviceWorker.getRegistration('./')
    if (!registration || registration.scope !== new URL('./', location.href).href) return unready()
  }
  registration.onupdatefound = () => {
    if (!registration.installing) return
    release.textContent = '正在下载游戏资源…'
    watch(registration.installing)
  }
  if (registration.installing) watch(registration.installing)
  if (registration.waiting) offerUpdate()
  if (registration.active?.state === 'activating') watch(registration.active)
  if (registration.active) verifyCache()
  else if (!registration.installing && !registration.waiting) unready()
}
check.onclick = async () => {
  check.disabled = true
  release.textContent = '正在检查更新…'
  try {
    if (!navigator.onLine) throw Error('Offline')
    if (!registration) await connect()
    if (!registration) throw Error('No service worker')
    await registration.update()
    if (registration.waiting) offerUpdate()
    else if (!registration.installing) release.textContent = '已是最新版本。'
    else release.textContent = '正在下载游戏资源…'
    verifyCache()
  } catch {
    release.textContent = '检查失败，请联网后再试。'
  } finally {
    check.disabled = false
  }
}
apply.onclick = () => {
  if (!window.confirm('重新打开团团小屋？本机存档会保留，未保存的草稿将丢失。')) return
  if (!registration.waiting) return location.reload()
  updating = true
  registration.waiting.postMessage('APPLY')
}
if ('serviceWorker' in navigator) {
  navigator.serviceWorker.addEventListener('controllerchange', () => {
    if (updating) location.reload()
    else if (registration) verifyCache()
  })
}
window.addEventListener('online', () => {
  if (!registration) connect().catch(unready)
  else verifyCache()
})
document.addEventListener('visibilitychange', () => {
  if (!document.hidden && registration && !registration.installing && !registration.waiting) {
    verifyCache()
    if (navigator.onLine) registration.update().catch(() => {})
  }
})
connect().catch(unready)
