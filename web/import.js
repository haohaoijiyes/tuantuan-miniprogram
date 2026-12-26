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
  if (!sameData(d, { ...design, ...fields })) throw Error('Incomplete data')
  return { studio: design, ...fields }
}

const filePicker = document.querySelector('#save-file')
const feedback = document.querySelector('#backup-status')
const previousKey = 'tuantuan.beforeImport'
const previous = document.querySelector('#previous-save')
function reportImport(message, error = false) {
  feedback.classList.toggle('error', error)
  feedback.textContent = message
  feedback.scrollIntoView({ block: 'nearest' })
}

function replaceSave(input) {
  let next
  try {
    next = parseSave(input)
  } catch {
    reportImport('存档格式不支持或数据不完整。请选择团团导出的格式 7 文件。', true)
    return
  }
  if (!storage || sessionChanged()) return reportImport('本机存储不可用或别处刚导入存档，请刷新后再试。', true)
  const keys = Object.keys(next).map(key => 'tuantuan.' + key)
  const original = new Map(keys.map(key => [key, storage.getItem(key)]))
  const haveProgress = [...original.values(), storage.getItem('tuantuan.accessory')].some(value => value !== null)
  const info = new Date(input.exportedAt).toLocaleString() + ' 的存档\n' +
    next.market.balance + ' 枚萝萝币，' + next.life.entries.length + ' 条生活记录，' +
    next.moodRecords.length + ' 条心情记录。\n\n'
  if (!window.confirm('导入 ' + info + '将替换本机进度和日记，未保存的草稿会丢失。' +
    (haveProgress ? '本机会保留一份替换前的备份，覆盖上一次备份。' : '') + '确认继续吗？')) return
  if (sessionChanged() || keys.some(key => original.get(key) !== storage.getItem(key))) {
    return reportImport('本机存档刚有变化，请重新选择文件。', true)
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
      reportImport('未能导入，已保留原存档。请检查可用空间和本机数据。', true)
    } catch {
      reportImport('存储异常，请保留备份文件并检查本机存档。', true)
    }
    return
  }
  location.reload()
}

document.querySelector('#import-save').onclick = () => filePicker.click()
filePicker.onchange = async () => {
  const file = filePicker.files[0]
  filePicker.value = ''
  if (!file) return
  if (file.size > 16 * 1024 * 1024) return reportImport('文件太大，请选择 16 MB 以内的团团存档。', true)
  try {
    replaceSave(JSON.parse(await file.text()))
  } catch {
    reportImport('无法读取文件，请选择导出的 JSON 存档。', true)
  }
}
if (storage && storage.getItem(previousKey)) previous.hidden = false
document.querySelector('#undo-import').onclick = () => {
  try { replaceSave(JSON.parse(storage.getItem(previousKey))) }
  catch { reportImport('无法读取本机备份。', true) }
}
document.querySelector('#clear-previous').onclick = () => {
  if (!window.confirm('删除上一次导入前的本机备份？当前进度会保留。')) return
  storage.removeItem(previousKey)
  previous.hidden = true
  reportImport('已删除旧备份。')
}
