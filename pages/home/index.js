const { moods, hugNotes } = require('./notes')

const games = require('./games')
const diary = require('./diary')

const startingMood = moods.find(mood => mood.id === 'hug')
const recordKey = 'tuantuan.moodRecords'
const breathSeconds = 24

Page({
  ...games.methods,
  ...diary.methods,
  data: {
    ...games.data,
    ...diary.data,
    choices: moods.map(({ id, label }) => ({ id, label })),
    moodId: startingMood.id,
    moodLabel: startingMood.label,
    noteIndex: 0,
    note: startingMood.notes[0],
    hugIndex: -1,
    hugging: false,
    panel: '',
    breathState: 'idle',
    breathPhase: '',
    breathRemaining: breathSeconds,
    draft: '',
    records: [],
    recordsReady: false,
    recordMessage: '',
  },

  visitFarm() { this.switchTab('farm') },

  onShow() {
    if ((this.data.tab === 'diary' || this.data.tab === 'review') && !this.data.form.kind) {
      this.openLife(this.data.date === this.data.today ? diary.today() : this.data.date)
    }
  },

  onResize() { this.measureBoard() },

  onHide() {
    this.pauseGame()
    this.stopBreathing()
  },

  onUnload() {
    clearInterval(this.gameTimer)
    clearInterval(this.breathTimer)
  },

  togglePanel(event) {
    const requested = event.currentTarget.dataset.panel
    const panel = this.data.panel === requested ? '' : requested
    this.stopBreathing()
    this.setData({ panel })
    if (panel === 'records') this.loadRecords()
    if (panel) {
      wx.nextTick(() => {
        if (this.data.panel === panel) wx.pageScrollTo({ selector: '.extras', duration: 240 })
      })
    }
  },

  startBreathing() {
    clearInterval(this.breathTimer)
    const started = Date.now()
    this.setData({ breathState: 'running', breathPhase: '吸气', breathRemaining: breathSeconds })
    this.breathTimer = setInterval(() => {
      const elapsed = Date.now() - started
      if (elapsed >= breathSeconds * 1000) {
        clearInterval(this.breathTimer)
        this.setData({ breathState: 'done', breathPhase: '', breathRemaining: 0 })
        return
      }
      const breathPhase = elapsed % 8000 < 4000 ? '吸气' : '呼气'
      const breathRemaining = breathSeconds - Math.floor(elapsed / 1000)
      if (breathRemaining !== this.data.breathRemaining) {
        this.setData({ breathPhase, breathRemaining })
      }
    }, 250)
  },

  stopBreathing() {
    clearInterval(this.breathTimer)
    if (this.data.breathState !== 'idle') {
      this.setData({ breathState: 'idle', breathPhase: '', breathRemaining: breathSeconds })
    }
  },

  loadRecords() {
    try {
      const stored = wx.getStorageSync(recordKey)
      if (stored !== '' && !Array.isArray(stored)) throw new Error('Invalid records')
      this.setData({ records: stored || [], recordsReady: true, recordMessage: '' })
    } catch (error) {
      this.setData({ recordsReady: false, recordMessage: '暂时读不到本机记录，收起后再打开试试。' })
    }
  },

  editDraft(event) {
    this.setData({ draft: event.detail.value })
  },

  writeRecords(records, changes) {
    try {
      const saved = wx.getStorageSync(recordKey)
      if (JSON.stringify(saved === '' ? [] : saved) !== JSON.stringify(this.data.records)) {
        this.setData({ recordMessage: '本机心情有更新，请重新打开记录后再修改。' })
        return false
      }
      wx.setStorageSync(recordKey, records)
    } catch (error) {
      this.setData({ recordMessage: '这次没能更新本机记录，可以再试一次。' })
      return false
    }
    this.setData({ records, ...changes })
    return true
  },

  saveRecord() {
    if (!this.data.recordsReady) return
    const now = new Date()
    const mood = moods.find(choice => choice.id === this.data.moodId)
    let timestamp = now.getTime()
    while (this.data.records.some(record => record.id === String(timestamp))) timestamp += 1
    const record = {
      id: String(timestamp),
      when: diary.stamp(now),
      mood: mood.label,
      text: this.data.draft.trim(),
    }
    this.writeRecords([record, ...this.data.records], { draft: '', recordMessage: '已留在这台设备上。' })
  },

  deleteRecord(event) {
    if (!this.data.recordsReady) return
    const id = event.currentTarget.dataset.id
    wx.showModal({
      title: '删掉这条记录？',
      content: '删除后，这台设备上就找不到这条记录了。',
      confirmText: '删除',
      success: result => {
        if (!result.confirm || !this.data.recordsReady) return
        const records = this.data.records.filter(record => record.id !== id)
        this.writeRecords(records, { recordMessage: '这条记录已删除。' })
      },
    })
  },

  selectMood(event) {
    const mood = moods.find(choice => choice.id === event.currentTarget.dataset.id)
    if (!mood) return

    if (mood.id === this.data.moodId) {
      if (this.data.hugging) {
        this.setData({ note: mood.notes[this.data.noteIndex], hugging: false })
      }
      return
    }

    this.setData({ moodId: mood.id, moodLabel: mood.label, noteIndex: 0, note: mood.notes[0], hugging: false })
  },

  showNextNote() {
    const mood = moods.find(choice => choice.id === this.data.moodId)
    const noteIndex = (this.data.noteIndex + 1) % mood.notes.length
    this.setData({ noteIndex, note: mood.notes[noteIndex], hugging: false })
  },

  giveHug() {
    const hugIndex = (this.data.hugIndex + 1) % hugNotes.length
    this.setData({ hugIndex, note: hugNotes[hugIndex], hugging: true })
  },
})
