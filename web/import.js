// Reuse the game's parsers. Reject files that would be silently repaired or lose fields.
function sameData(a, b) {
  if (a === b) return true
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false
  const keys = Object.keys(a)
  return keys.length === Object.keys(b).length && keys.every(k =>
    Object.prototype.hasOwnProperty.call(b, k) && sameData(a[k], b[k]))
}

function parseSave(backup) {
  if (backup?.format !== 'tuantuan' || backup.version !== 7 ||
      typeof backup.exportedAt !== 'string' || !Number.isFinite(Date.parse(backup.exportedAt))) throw Error('Unknown backup')
  const d = backup.data
  const life = diaryModule.exports.readLife(d.life)
  const moodRecords = d.moodRecords.map(({ id, when, mood, text }) => {
    if (typeof id !== 'string' || !id || !diaryModule.exports.valid(when) ||
        typeof mood !== 'string' || typeof text !== 'string') throw Error('Invalid mood')
    return { id, when, mood, text }
  })
  for (const list of [life.entries, moodRecords]) {
    if (new Set(list.map(row => row.id)).size !== list.length) throw Error('Duplicate record')
  }
  const design = studio.exports.design(d)
  const fields = {
    kitten: d.kitten === null ? null : kitten.exports.readCat(d.kitten),
    games: gamesModule.exports.records(d.games), market: market.exports.read(d.market), life, moodRecords,
  }
  if (design.space && ![design.space, ...Object.keys(design.otherRooms)].every(id =>
    id === 'home' || fields.market.expanded?.includes(id))) throw Error('Locked room')
  if (!sameData(d, { ...design, ...fields })) throw Error('Incomplete data')
  return { studio: design, ...fields }
}

const filePicker = document.querySelector('#save-file')
const feedback = document.querySelector('#backup-status')
const previousKey = 'tuantuan.beforeImport'
const previous = document.querySelector('#previous-save')
function reportBackup(message, error = false) {
  feedback.classList.toggle('error', error)
  feedback.textContent = message
  feedback.scrollIntoView({ block: 'nearest' })
}

function replaceSave(input) {
  let next
  try {
    next = parseSave(input)
  } catch {
    reportBackup('存档格式不支持或数据不完整。请选择团团导出的格式 7 文件。', true)
    return
  }
  if (!storage || sessionChanged()) return reportBackup('本机存储不可用或别处刚导入存档，请刷新后再试。', true)
  const keys = Object.keys(next).map(key => 'tuantuan.' + key)
  const original = new Map(keys.map(key => [key, storage.getItem(key)]))
  const haveProgress = [...original.values(), storage.getItem('tuantuan.accessory')].some(value => value !== null)
  const info = new Date(input.exportedAt).toLocaleString() + ' 的存档\n' +
    totals(next) + '。\n\n'
  if (!window.confirm('导入 ' + info + '将替换本机进度和日记，未保存的草稿会丢失。' +
    (haveProgress ? '本机会保留一份替换前的备份，覆盖上一次备份。' : '') + '确认继续吗？')) return
  if (sessionChanged() || keys.some(key => original.get(key) !== storage.getItem(key))) {
    return reportBackup('本机存档刚有变化，请重新选择文件。', true)
  }
  const written = []
  const write = (key, raw) => raw === null ? storage.removeItem(key) : storage.setItem(key, raw)
  try {
    if (haveProgress) {
      // Read from persistent storage, never export unsaved previews as an undo point.
      const current = makeBackup()
      original.set(previousKey, storage.getItem(previousKey))
      write(previousKey, JSON.stringify(current))
      written.push(previousKey)
    }
    for (const [name, value] of Object.entries(next)) {
      const key = 'tuantuan.' + name
      write(key, value === null ? null : JSON.stringify(value))
      written.push(key)
    }
    storage.setItem(importKey, String(Date.now()))
  } catch {
    // Free the newly written space first, so rollback also works on quota errors.
    try {
      for (const key of written) storage.removeItem(key)
      for (const key of written) write(key, original.get(key))
      reportBackup('未能导入，已保留原存档。请检查可用空间和本机数据。', true)
    } catch {
      reportBackup('存储异常，请保留备份文件并检查本机存档。', true)
    }
    return
  }
  location.reload()
}

const maxBytes = 16 * 1024 * 1024
const checkFile = document.querySelector('#check-file')
const panel = document.querySelector('#text-panel')
const openText = document.querySelector('#text-save')
const summary = document.querySelector('#save-summary')
const manualCopy = document.querySelector('#manual-copy')
const pasted = document.querySelector('#paste-save')
const restoreText = document.querySelector('#restore-text')

function totals(data) {
  return data.market.balance + ' 枚萝萝币，' + data.life.entries.length + ' 条生活记录，' +
    data.moodRecords.length + ' 条心情记录'
}

// Compare the saved fields only. A new export always has a different timestamp.
function verifyBackup(input) {
  try {
    parseSave(input)
  } catch {
    reportBackup('备份不完整或格式不支持。本机进度未改动。', true)
    return false
  }
  let match
  try {
    match = sameData(input.data, makeBackup().data) ? '与当前进度一致。' : '与当前进度有差异。'
  } catch {
    match = '无法读取当前进度进行比对。'
  }
  reportBackup('备份可读，' + new Date(input.exportedAt).toLocaleString() + ' 导出，' +
    totals(input.data) + '。' + match + '未导入。')
  return true
}

// Separate pickers prevent a cancelled verification from changing the next import.
document.querySelector('#import-save').onclick = () => filePicker.click()
document.querySelector('#check-save').onclick = () => {
  feedback.textContent = ''
  checkFile.click()
}
for (const picker of [filePicker, checkFile]) {
  picker.onchange = async () => {
    const file = picker.files[0]
    picker.value = ''
    if (!file) return
    if (file.size > maxBytes) return reportBackup('文件太大，请选择 16 MB 以内的团团存档。', true)
    try {
      const input = JSON.parse(await file.text())
      if (picker === checkFile) verifyBackup(input)
      else replaceSave(input)
    } catch {
      reportBackup('无法读取文件，请选择团团导出的 JSON 或 TXT 文件。', true)
    }
  }
}

function showProgress(data) {
  summary.textContent = (storage ? '本机存档' : '仅本次打开有效') + '\n' + totals(data)
}

openText.onclick = () => {
  panel.hidden = !panel.hidden
  openText.setAttribute('aria-expanded', String(!panel.hidden))
  feedback.textContent = ''
  manualCopy.hidden = restoreText.hidden = true
  manualCopy.value = pasted.value = ''
  if (panel.hidden) return
  try {
    showProgress(makeBackup().data)
  } catch {
    summary.textContent = '无法读取完整进度，请保留浏览器数据。'
  }
  panel.scrollIntoView({ block: 'nearest' })
}

document.querySelector('#copy-save').onclick = async () => {
  let text
  manualCopy.hidden = true
  try {
    const backup = makeBackup()
    showProgress(backup.data)
    text = JSON.stringify(backup)
  } catch {
    return reportBackup('读不到完整的存档，未导出。请保留浏览器数据。', true)
  }
  try {
    await navigator.clipboard.writeText(text)
    if (!panel.hidden) reportBackup('已复制，记得粘贴到本机笔记并保存。' + draftNotice())
  } catch {
    if (panel.hidden) return
    // In-app browsers may block clipboard access. Allow an explicit long press instead.
    manualCopy.value = text
    manualCopy.hidden = false
    manualCopy.select()
    reportBackup('请长按上方选中的文字，全选复制到本机笔记并保存。' + draftNotice())
  }
}

pasted.oninput = () => {
  restoreText.hidden = true
  feedback.textContent = ''
}
document.querySelector('#check-text').onclick = () => {
  restoreText.hidden = true
  if (new Blob([pasted.value]).size > maxBytes) return reportBackup('文字备份不能超过 16 MB。', true)
  try {
    restoreText.hidden = !verifyBackup(JSON.parse(pasted.value))
  } catch {
    reportBackup('请从笔记复制完整的存档文字，粘贴后再核对。', true)
  }
}
restoreText.onclick = () => {
  try { replaceSave(JSON.parse(pasted.value)) }
  catch { reportBackup('无法读取文字备份，请重新核对。', true) }
}

if (storage && storage.getItem(previousKey)) previous.hidden = false
document.querySelector('#undo-import').onclick = () => {
  try { replaceSave(JSON.parse(storage.getItem(previousKey))) }
  catch { reportBackup('无法读取本机备份。', true) }
}
document.querySelector('#clear-previous').onclick = () => {
  if (!window.confirm('删除上一次导入前的本机备份？当前进度会保留。')) return
  storage.removeItem(previousKey)
  previous.hidden = true
  reportBackup('已删除旧备份。')
}
