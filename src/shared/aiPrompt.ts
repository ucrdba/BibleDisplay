const EXAMPLE = [
  'Lesson: The Exodus',
  '> Thirty minutes. Bring the map handout.',
  'ex 14:21-31',
  '> Ask who remembers how the sea was parted.',
  'map: The Exodus and Conquest of Canaan',
  '> Trace the route from Goshen to Sinai.',
  'ex 15:1-2',
].join('\n')

/** What Copy AI prompt puts on the clipboard: the format, the maps that may be used, and a line to fill in. */
export function lessonPrompt(mapTitles: string[]): string {
  return [
    'Write a Bible lesson on ___ for ___, using the King James Version.',
    '',
    'Write it for the Bible Display app, in this plain-text format:',
    '- The first line is "Lesson: " and the title.',
    '- Each step is one line with one Bible reference, such as "jn 3:16-18", "ps 23", "gen 1:1-5" or "luke 1:18..".',
    '  Use only real verses of the King James Version.',
    '- A step can instead be a map: "map: " and one of the map names listed below, written exactly as listed.',
    '- A line starting with "> " is a private note for the teacher about the step above it, such as a question',
    '  to ask the class. Notes before the first step are about the whole lesson. The class never sees notes.',
    '- Lines starting with "#" are comments.',
    '',
    'Example:',
    '```',
    EXAMPLE,
    '```',
    '',
    'The maps you may use:',
    ...(mapTitles.length > 0 ? mapTitles.map(t => `- ${t}`) : ['(none: do not use map: steps)']),
    '',
    'Answer with only the lesson text, in one code block.',
  ].join('\n')
}
