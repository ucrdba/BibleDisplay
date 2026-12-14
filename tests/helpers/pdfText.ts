// WinAnsi characters that differ from Latin-1.
const WIN_ANSI: Record<number, string> = { 0x92: '’', 0x96: '–', 0x97: '—' }

/** The text drawn by an uncompressed PDFKit file, one string for each drawing operation. */
export function pdfText(pdf: Buffer): string[] {
  return [...pdf.toString('latin1').matchAll(/\[([^\]]*)\] TJ/g)].map(([, ops]) =>
    [...ops.matchAll(/<([0-9a-f]*)>/g)]
      .map(([, hex]) => [...Buffer.from(hex, 'hex')].map(c => WIN_ANSI[c] ?? String.fromCharCode(c)).join(''))
      .join(''),
  )
}
