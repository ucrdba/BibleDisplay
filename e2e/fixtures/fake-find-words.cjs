// Stands in for find-words.py in the e2e test: no words heard, so verse starts are shared out by verse length.
// Usage: node fake-find-words.cjs <recording> <output.json>; waits FAKE_FIND_WORDS_MS first (default 0).
const { writeFileSync } = require('node:fs')
const [, , , out] = process.argv
setTimeout(() => writeFileSync(out, JSON.stringify({ duration: 40, words: [], pauses: [] })), Number(process.env.FAKE_FIND_WORDS_MS ?? 0))
