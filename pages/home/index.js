const { moods, hugNotes } = require('./notes')

const startingMood = moods.find(mood => mood.id === 'hug')
const recordKey = 'tuantuan.moodRecords'
const petReplies = ['团团眯起了眼睛。', '团团轻轻蹭了蹭你的手。', '团团把脸凑近了一点。']
const breathSeconds = 24

Page({
  data: {
    choices: moods.map(({ id, label }) => ({ id, label })),
    moodId: startingMood.id,
    moodLabel: startingMood.label,
    noteIndex: 0,
    note: startingMood.notes[0],
    hugIndex: -1,
    hugging: false,
    petReply: '',
    panel: '',
    breathState: 'idle',
    breathPhase: '',
    breathRemaining: breathSeconds,
    draft: '',
    records: [],
    recordsReady: false,
    recordMessage: '',
  },

  onHide() {
    this.clearPet()
    this.stopBreathing()
  },

  onUnload() {
    clearTimeout(this.petTimer)
    clearInterval(this.breathTimer)
  },

  clearPet() {
    clearTimeout(this.petTimer)
    if (this.data.petReply) this.setData({ petReply: '' })
  },

  petTuantuan() {
    clearTimeout(this.petTimer)
    const index = this.petIndex || 0
    this.petIndex = (index + 1) % petReplies.length
    this.setData({ petReply: petReplies[index] })
    this.petTimer = setTimeout(() => this.clearPet(), 1800)
  },

  togglePanel(event) {
    const requested = event.currentTarget.dataset.panel
    const panel = this.data.panel === requested ? '' : requested
    this.stopBreathing()
    this.setData({ panel })
    if (panel === 'records') this.loadRecords()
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
      wx.setStorageSync(recordKey, records)
    } catch (error) {
      this.setData({ recordMessage: '这次没能更新本机记录，可以再试一次。' })
      return
    }
    this.setData({ records, ...changes })
  },

  saveRecord() {
    if (!this.data.recordsReady) return
    const now = new Date()
    const pad = number => String(number).padStart(2, '0')
    const date = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`
    const time = `${pad(now.getHours())}:${pad(now.getMinutes())}`
    const mood = moods.find(choice => choice.id === this.data.moodId)
    let timestamp = now.getTime()
    while (this.data.records.some(record => record.id === String(timestamp))) timestamp += 1
    const record = {
      id: String(timestamp),
      when: `${date} ${time}`,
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
