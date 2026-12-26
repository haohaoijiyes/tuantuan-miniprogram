// Browser equivalents of the WeChat APIs used by the home page.
const memory = new Map()
let storage
try {
  storage = window.localStorage
} catch {
  document.querySelector('#storage-warning').hidden = false
}
const wx = {
  getStorageSync(key) {
    const value = storage ? storage.getItem(key) : memory.get(key)
    return value ? JSON.parse(value) : ''
  },
  setStorageSync(key, data) {
    if (storage) storage.setItem(key, JSON.stringify(data))
    else memory.set(key, JSON.stringify(data))
  },
  showModal({title, content, success}) {
    success({ confirm: window.confirm(title + '\n' + content) })
  },
  nextTick(fn) { requestAnimationFrame(fn) },
  pageScrollTo({selector}) {
    document.querySelector(selector)?.scrollIntoView({
      behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'instant' : 'smooth',
    })
  },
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

    const updates = []
    for (const {name, value: pattern} of [...node.attributes]) {
      if (name === 'bindtap') node.addEventListener('click', event => instance[pattern](event))
      if (name === 'bindinput') node.addEventListener('input', () => {
        instance[pattern]({ detail: { value: node.value } })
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
          else if (name === 'value') {
            if (node.value !== next) node.value = next
          } else node.setAttribute(name, next)
        })
      }
    }
    const children = [...node.childNodes].map(child => bind(child, item)).filter(Boolean)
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
  triggerEvent(name) { page[host.getAttribute('bind:' + name)]() },
}
mount('room', shadow, actor, roomBindings)
room.lifetimes.attached.call(actor)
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
  }
})
window.addEventListener('pagehide', () => {
  page.onUnload()
  room.lifetimes.detached.call(actor)
})
