import { describe, expect, it } from 'vitest'
import { osisToNote } from '../../data/lib/commentary/noteText'

describe('osisToNote', () => {
  it('turns a JFB note into a bold heading and plain text', () => {
    const osis =
      '<div type="x-milestone" subType="x-preverse" sID="pv1"/><div sID="g1" type="x-p"/><div type="x-milestone" subType="x-preverse" eID="pv1"/>' +
      '<hi type="bold">14-16. And as Moses, &amp;c.--</hi>Here now, in <reference osisRef="John.3.12">Joh 3:12</reference>. <div eID="g1" type="x-p"/>'
    expect(osisToNote(osis)).toBe('**14-16. And as Moses, &c.--**Here now, in Joh 3:12.')
  })

  it('makes titles bold paragraphs and table rows lines of their own', () => {
    const osis =
      '<title type="x-s2">Chapter 3</title> <div sID="a" type="x-p"/> <div eID="a" type="x-p"/> <table> ' +
      "<row><cell>Christ's discourse with Nicodemus.</cell><cell>(1-21)</cell></row> </table> " +
      '<div sID="b" type="x-p"/><hi type="bold">Verses 1-8</hi> <div eID="b" type="x-p"/> Nicodemus was afraid.'
    expect(osisToNote(osis)).toBe("**Chapter 3**\n\nChrist's discourse with Nicodemus. (1-21)\n\n**Verses 1-8**\n\nNicodemus was afraid.")
  })

  it('keeps italics and escapes literal asterisks and backslashes', () => {
    expect(osisToNote('<hi type="italic">selah</hi> 2 * 3 \\ x')).toBe('*selah* 2 \\* 3 \\\\ x')
  })

  it('drops empty emphasis and notes that are only markup', () => {
    expect(osisToNote('<hi type="bold"></hi>Text')).toBe('Text')
    expect(osisToNote('<chapter n="3" osisID="John.3" sID="John.3"/> <div eID="g" type="x-p"/> <div eID="h" type="introduction"/> ')).toBe('')
  })

  it('reads character references', () => {
    expect(osisToNote('&#233;t&#xE9; &lt;b&gt; &quot;q&quot; &apos;')).toBe('été <b> "q" \'')
  })
})
