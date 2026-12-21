// Stands in for the speech tool in video 17, so finding verse times takes seconds on screen instead of hours.
// Usage: node demo-find-words.cjs <recording> <output.json>; writes "no words heard" after 5 s (or the milliseconds in
// delay.txt in the folder it runs from, which the video lowers before Carry on), so verse starts are shared out by
// verse length.
const { existsSync, readFileSync, writeFileSync } = require('node:fs')
const [, , , out] = process.argv
const delay = existsSync('delay.txt') ? Number(readFileSync('delay.txt', 'utf8')) : 5000
setTimeout(() => writeFileSync(out, JSON.stringify({ duration: 40, words: [], pauses: [] })), delay)
