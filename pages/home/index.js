const { moods, hugNotes } = require('./notes')

const startingMood = moods.find(mood => mood.id === 'hug')

Page({
  data: {
    choices: moods.map(({ id, label }) => ({ id, label })),
    moodId: startingMood.id,
    noteIndex: 0,
    note: startingMood.notes[0],
    hugIndex: -1,
    hugging: false,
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

    this.setData({ moodId: mood.id, noteIndex: 0, note: mood.notes[0], hugging: false })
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
