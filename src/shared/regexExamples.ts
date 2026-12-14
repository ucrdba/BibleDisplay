export interface RegexExample {
  pattern: string
  finds: string
  /** How many verses it finds in the whole Bible, and one of them (both checked by the tests). */
  verses: number
  such: string
}

/** The examples in Help. Plain words first, then one new idea at a time. */
export const REGEX_EXAMPLES: RegexExample[] = [
  { pattern: String.raw`faith.*love`, finds: 'faith, with love later in the same verse', verses: 16, such: 'Gal 5:6' },
  { pattern: String.raw`grace.*peace|peace.*grace`, finds: 'grace and peace in either order', verses: 18, such: 'Rom 1:7' },
  { pattern: String.raw`love.{0,20}neighbour`, finds: 'love and neighbour close together (at most 20 letters and spaces between)', verses: 9, such: 'Lev 19:18' },
  { pattern: String.raw`\blove\b`, finds: 'love on its own, not loved or beloved', verses: 281, such: 'Gen 27:4' },
  { pattern: String.raw`\blov(e|ed|eth|est|ing)\b`, finds: 'love, loved, loveth, lovest and loving, but not lovely or lover', verses: 413, such: 'Gen 22:2' },
  { pattern: String.raw`\bpray\w*`, finds: 'every word that starts with pray: prayed, prayer, praying…', verses: 508, such: 'Gen 12:13' },
  { pattern: String.raw`\b(Elijah|Elias)\b`, finds: 'Elijah under his Old and New Testament names', verses: 93, such: '1Ki 17:1' },
  { pattern: String.raw`\b(Isaiah|Esaias)\b`, finds: 'Isaiah under both names', verses: 53, such: '2Ki 19:2' },
  { pattern: String.raw`\b(fear not|be not afraid)\b`, finds: 'either way of saying “do not be afraid”', verses: 88, such: 'Gen 15:1' },
  { pattern: String.raw`holy (ghost|spirit)`, finds: 'Holy Ghost or Holy Spirit', verses: 96, such: 'Mat 1:18' },
  { pattern: String.raw`forty (days|years)`, finds: 'forty days or forty years', verses: 66, such: 'Gen 7:4' },
  { pattern: String.raw`I am the (way|door|resurrection|good shepherd|light|bread)`, finds: 'sayings of Jesus that begin “I am the…”', verses: 10, such: 'Joh 6:35' },
  { pattern: String.raw`\bsons? of God\b`, finds: 'son of God or sons of God', verses: 58, such: 'Gen 6:2' },
  { pattern: String.raw`\bwom[ae]n\b`, finds: 'woman or women', verses: 509, such: 'Gen 2:22' },
  { pattern: String.raw`^Blessed (is|are)`, finds: 'verses that begin with Blessed is or Blessed are', verses: 38, such: 'Psa 1:1' },
  { pattern: String.raw`for ever\.$`, finds: 'verses that end with for ever.', verses: 131, such: 'Gen 13:15' },
  { pattern: String.raw`\b(\w+), \1\b`, finds: 'a word said twice: Abraham, Abraham; Verily, verily', verses: 122, such: 'Gen 22:11' },
  { pattern: String.raw`^(?!.*\blaw\b).*\bgrace\b`, finds: 'verses with grace but without law', verses: 152, such: 'Gen 6:8' },
]
