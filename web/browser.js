// Browser equivalents of the WeChat APIs used by the home page.
const memory = new Map()
const importKey = 'tuantuan.importTime'
let storage, openedAt
try {
  storage = window.localStorage
  openedAt = storage.getItem(importKey)
} catch {
  storage = null
  document.querySelector('#storage-warning').hidden = false
}
function sessionChanged() {
  return storage && storage.getItem(importKey) !== openedAt
}
window.addEventListener('storage', event => {
  if (event.key === importKey && sessionChanged()) location.reload()
})
const wx = {
  getStorageSync(key) {
    const value = storage ? storage.getItem(key) : memory.get(key)
    return value ? JSON.parse(value) : ''
  },
  setStorageSync(key, data) {
    if (sessionChanged()) throw Error('Stale save')
    if (storage) storage.setItem(key, JSON.stringify(data))
    else memory.set(key, JSON.stringify(data))
  },
  showModal({title, content, success}) {
    success({ confirm: window.confirm(title + '\n' + content) })
  },
  createInnerAudioContext() {
    const audio = new Audio()
    return {
      set src(path) { audio.src = assets[path] },
      play() { audio.play().catch(() => {}) },
      stop() { audio.pause(); audio.currentTime = 0 },
      destroy() { audio.pause(); audio.removeAttribute('src') },
    }
  },
  vibrateShort() { navigator.vibrate?.(15) },
  prefersReducedMotion() { return matchMedia('(prefers-reduced-motion: reduce)').matches },
  nextTick(fn) { requestAnimationFrame(fn) },
  pageScrollTo({selector, scrollTop}) {
    if (scrollTop !== undefined) return window.scrollTo(0, scrollTop)
    document.querySelector(selector)?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  },
}

// Safari can ignore viewport scale limits. Cancel only native zoom gestures,
// never touchend or pointer events used by rapid taps, dragging and lion pinches.
if ('ongesturestart' in window || 'GestureEvent' in window) {
  const stopZoom = event => {
    if (event.cancelable && (!event.touches || event.touches.length > 1)) event.preventDefault()
  }
  for (const type of ['gesturestart', 'gesturechange', 'touchmove']) {
    document.addEventListener(type, stopZoom, { capture: true, passive: false })
  }
}

// Capture each finger so a fast fling can finish outside the character.
function bindGestures(node, instance) {
  const points = new Map()
  const events = { pointerdown: 'bindtouchstart', pointermove: 'catchtouchmove',
    pointerup: 'bindtouchend', pointercancel: 'bindtouchcancel' }
  node.addEventListener('contextmenu', event => event.preventDefault())
  for (const [type, attribute] of Object.entries(events)) {
    node.addEventListener(type, event => {
      if (type === 'pointerdown') {
        if (node.classList.contains('game-board') && event.target.closest('button')) return
        if (event.button !== 0) return
        node.setPointerCapture(event.pointerId)
        const scene = node.closest('.scene')
        if (scene) instance.sceneWidth = scene.getBoundingClientRect().width
      } else if (!points.has(event.pointerId)) return
      if (type === 'pointercancel') points.clear()
      else if (type === 'pointerup') points.delete(event.pointerId)
      else points.set(event.pointerId, event)
      const catBox = type === 'pointerup' && instance.foodDrag
        ? node.getRootNode().querySelector('.cat-spot').getBoundingClientRect() : null
      if (!node.hasAttribute(attribute)) return
      instance[node.getAttribute(attribute)]({
        board: node.classList.contains('game-board') ? node.getBoundingClientRect() : null,
        currentTarget: node, touches: [...points.values()], changedTouches: [event], catBox,
      })
    })
  }
}

// Bind the small set of directives in the current WXML. Keep elements in
// place on setData so keyboard focus, animation progress and scroll survive.
function mount(name, parent, instance, expressions) {
  const fragment = document.getElementById(name).content.cloneNode(true)
  const value = (token, item) => expressions[Number(token.slice(2, -2))](instance.data, item)
  const expand = (text, item) => text.replace(/{{\d+}}/g, token => value(token, item) ?? '')

  function bind(node, item) {
    if (node.nodeType === Node.TEXT_NODE) {
      const pattern = node.data
      if (pattern.includes('{{')) return () => { node.data = expand(pattern, item) }
      return
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return
    const loop = node.getAttribute('wx:for')
    if (loop) {
      node.removeAttribute('wx:for')
      const end = document.createComment('list')
      node.replaceWith(end)
      let previous, rows = []
      return () => {
        const list = value(loop, item)
        if (previous !== list) {
          rows.forEach(row => row.element.remove())
          rows = list.map(entry => {
            const element = node.cloneNode(true)
            end.before(element)
            return { element, update: bind(element, entry) }
          })
          previous = list
        }
        rows.forEach(row => row.update())
      }
    }

    if (node.hasAttribute('bindtouchstart')) bindGestures(node, instance)
    const updates = []
    for (const {name, value: pattern} of [...node.attributes]) {
      if (name === 'bindtap') node.addEventListener('click', event => instance[pattern](event))
      if (name === 'bindinput') node.addEventListener('input', () => {
        instance[pattern]({ currentTarget: node, detail: { value: node.value } })
      })
      if (name === 'wx:if' || name === 'wx:elif' || name === 'wx:else') {
        updates.push(() => {
          // A later branch is eligible only if all earlier branches were hidden.
          let sibling = node.previousElementSibling
          let eligible = true
          while (name !== 'wx:if' && sibling) {
            if (!sibling.hidden) eligible = false
            if (sibling.hasAttribute('wx:if')) break
            sibling = sibling.previousElementSibling
          }
          node.hidden = !eligible || (name !== 'wx:else' && !value(pattern, item))
        })
      } else if (name === 'data-asset' || pattern.includes('{{')) {
        let previous
        updates.push(() => {
          const next = expand(pattern, item)
          if (next === previous) return
          previous = next
          if (name === 'data-asset') node.src = assets[next]
          else if (name === 'disabled') node.disabled = next === 'true'
          else if (name === 'type' && node.tagName === 'INPUT') {
            node.type = 'text'
            node.inputMode = next === 'digit' ? 'decimal' : next === 'number' ? 'numeric' : 'text'
          } else if (name === 'value') {
            if (node.value !== next) node.value = next
          } else node.setAttribute(name, next)
        })
      }
    }
    const children = [...node.childNodes].map(child => bind(child, item)).filter(Boolean)
    if (node.tagName === 'PICKER') {
      const input = document.createElement('input')
      input.type = node.getAttribute('mode')
      input.setAttribute('aria-label', node.getAttribute('aria-label'))
      node.append(input)
      input.addEventListener('change', () => {
        if (input.value) instance[node.getAttribute('bindchange')]({
          currentTarget: node, detail: { value: input.value },
        })
      })
      updates.push(() => {
        input.max = node.getAttribute('end') || ''
        input.min = node.getAttribute('start') || ''
        input.value = node.value || ''
      })
    }
    return () => {
      updates.forEach(update => update())
      children.forEach(update => update())
    }
  }

  const updates = [...fragment.childNodes].map(node => bind(node)).filter(Boolean)
  parent.append(fragment)
  const render = () => updates.forEach(update => update())
  instance.setData = patch => {
    Object.assign(instance.data, patch)
    render()
  }
  render()
}

mount('home', document.querySelector('main'), page, homeBindings)
const host = document.querySelector('tuantuan-room')
const shadow = host.attachShadow({ mode: 'open' })
shadow.append(document.getElementById('room-style').content.cloneNode(true))
const actor = {
  data: { ...room.data, mood: host.getAttribute('mood') },
  ...room.methods,
  triggerEvent(name, detail) { page[host.getAttribute('bind:' + name)]({ detail }) },
}
page.selectComponent = selector => selector === '#my-room' ? actor : null
mount('room', shadow, actor, roomBindings)
room.lifetimes.attached.call(actor)
document.getElementById('launch')?.remove()
new MutationObserver(() => {
  const previous = actor.data.mood
  const next = host.getAttribute('mood')
  if (previous !== next) {
    actor.setData({ mood: next })
    room.properties.mood.observer.call(actor, next, previous)
  }
}).observe(host, { attributes: true, attributeFilter: ['mood'] })

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    page.onHide()
    room.pageLifetimes.hide.call(actor)
  } else {
    page.onShow()
    room.pageLifetimes.show.call(actor)
  }
})
window.addEventListener('pagehide', () => {
  page.onUnload()
  room.lifetimes.detached.call(actor)
})

// Read only this game's saved fields. Other sites on the same GitHub Pages
// origin can share localStorage, and the records panel may never have opened.
function makeBackup() {
  const look = wx.getStorageSync('tuantuan.studio')
  const savedLook = look === '' ? studio.exports.design({ accessory: wx.getStorageSync('tuantuan.accessory') }) : look
  const cat = wx.getStorageSync('tuantuan.kitten')
  const life = diaryModule.exports.readLife(wx.getStorageSync('tuantuan.life'))
  const saved = wx.getStorageSync('tuantuan.moodRecords')
  const moodRecords = saved === '' ? [] : saved
  if (!Array.isArray(moodRecords)) throw Error('Invalid mood records')
  const backup = {
    format: 'tuantuan',
    version: 7,
    exportedAt: new Date().toISOString(),
    data: { ...savedLook, games: gamesModule.exports.records(), market: market.exports.read(), kitten: cat === '' ? null : cat, life, moodRecords },
  }
  parseSave(backup)
  return backup
}

function draftNotice() {
  return (['closet', 'decor'].includes(actor.data.mode) ? '试用中的改动未导出。' : '') +
    (page.data.draft.trim() || page.data.form.kind ? '未保存的草稿未导出。' : '')
}

function backupName(backup, extension) {
  return 'tuantuan-' + backup.exportedAt.replace(/[:.]/g, '-') + extension
}

function readForExport() {
  feedback.textContent = ''
  try {
    return makeBackup()
  } catch {
    reportBackup('读不到完整的存档，未导出。请保留浏览器数据，稍后重试。', true)
  }
}

// Some Android in-app browsers lose blob downloads. Keep a separate, user-initiated
// system save path. Plain text is also accepted by more system file targets than JSON.
const saveAs = document.querySelector('#save-as')
function canShareTextFile() {
  try {
    return !!(navigator.share && navigator.canShare && navigator.canShare({
      files: [new File(['{}'], 'tuantuan.txt', { type: 'text/plain' })],
    }))
  } catch { return false }
}
const hasPicker = typeof window.showSaveFilePicker === 'function'
const shareFile = canShareTextFile()
saveAs.hidden = !hasPicker && !shareFile
saveAs.onclick = async () => {
  const backup = readForExport()
  if (!backup) return
  const text = JSON.stringify(backup, null, 2)
  const name = backupName(backup, '.txt')
  saveAs.disabled = true
  try {
    if (hasPicker) {
      const handle = await window.showSaveFilePicker({
        suggestedName: name,
        types: [{ description: '团团文字存档', accept: { 'text/plain': ['.txt'] } }],
      })
      const writer = await handle.createWritable()
      try {
        await writer.write(text)
        await writer.close()
      } catch (error) {
        try { await writer.abort() } catch {}
        throw error
      }
      // The picker returning a handle alone doesn't mean the file reached disk.
      const copy = await handle.getFile()
      if (await copy.text() !== text) throw Error('Read back failed')
      reportBackup('已写入并核对「' + copy.name + '」。请保留在所选文件夹。' + draftNotice())
      return
    }
    if (!window.confirm('将打开系统分享菜单。存档包含私人日记，请只选择「存储到文件」或本机文件管理器。没有保存选项时请取消，改用文字备份。')) return
    await navigator.share({ files: [new File([text], name, { type: 'text/plain' })] })
    reportBackup('请在所选文件夹查找 ' + name + '，再点「核对文件」。' + draftNotice())
  } catch (error) {
    if (error.name === 'AbortError') reportBackup('已取消另存，本机进度未改动。')
    else reportBackup('无法确认文件已保存。请核对文件，或改用「文字备份」。', true)
  } finally {
    saveAs.disabled = false
  }
}

document.querySelector('#export-save').addEventListener('click', () => {
  const backup = readForExport()
  if (!backup) return
  try {
    const file = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json;charset=utf-8' })
    const name = backupName(backup, '.json')
    // Standalone iOS apps may have no download manager. Offer the system Files destination.
    if (navigator.standalone && navigator.canShare && navigator.share && window.File) {
      const files = [new File([file], name, { type: 'application/json' })]
      if (navigator.canShare({ files })) {
        navigator.share({ files }).then(() => {
          reportBackup('请在「文件」中确认保存，再点「核对文件」。' + draftNotice())
        }).catch(error => {
          reportBackup(error.name === 'AbortError' ? '已取消导出。' : '无法分享文件，请改用「文字备份」。')
        })
        return
      }
    }
    const link = document.createElement('a')
    if (!('download' in link)) throw Error('Download unavailable')
    const url = URL.createObjectURL(file)
    link.href = url
    link.download = name
    document.body.append(link)
    try {
      link.click()
    } finally {
      link.remove()
      // Mobile browsers may start reading the blob after the click handler returns.
      setTimeout(() => URL.revokeObjectURL(url), 60000)
    }
    reportBackup('已请求下载 ' + name + '（' + totals(backup.data) + '）。请在浏览器下载列表中确认，再点「核对文件」。找不到时可用' +
      (saveAs.hidden ? '「文字备份」。' : '「另存文件」或「文字备份」。') +
      draftNotice())
  } catch {
    reportBackup('无法下载存档，请改用「文字备份」。', true)
  }
})
