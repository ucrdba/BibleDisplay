// Stands in for the speech tool in video 17, so finding verse times takes seconds on screen instead of hours.
// Usage: node demo-find-words.cjs <recording> <output.json>; writes "no words heard" after 2.5 s, so verse starts are
// shared out by verse length.
const { writeFileSync } = require('node:fs')
const [, , , out] = process.argv
setTimeout(() => writeFileSync(out, JSON.stringify({ duration: 40, words: [], pauses: [] })), 2500)
