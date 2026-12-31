import { useCallback, useRef, useState } from 'react'
import { REGEX_EXAMPLES } from '../../../shared/regexExamples'
import { formatLength, videosForTopic, type HelpTopic, type VideoEntry } from '../../../shared/videos'
import { helpDocument } from './helpDocument'
import { HelpIndex } from './HelpIndex'
import { ReleaseNotes } from './ReleaseNotes'
import { VideoPlayer } from './VideoPlayer'

/** The parts a pattern is built from. */
const REGEX_PARTS: [string, string][] = [
  ['.*', 'anything, or nothing, in between'],
  ['|', 'or'],
  ['( )', 'keeps a set of choices together'],
  [String.raw`\b`, 'the edge of a word, so you get only the whole word'],
  [String.raw`\w*`, 'the rest of a word, whatever it is'],
  ['[ae]', 'one letter, either a or e'],
  ['?', 'the letter before it may be missing'],
  ['^', 'the start of the verse'],
  ['$', 'the end of the verse'],
  [String.raw`\.`, 'a real period (a period alone means “any one character”)'],
]

interface Props {
  version: string
  /** The bundled instruction videos; none in a copy without them. */
  videos?: VideoEntry[]
  /** Videos start with captions showing (Settings); on when not given. */
  captions?: boolean
  onClose(): void
}

/** "▶ Watch how" links under a Help heading, one per video on that topic; nothing when there are none. */
function WatchHow({ topic, videos, onPlay }: { topic: HelpTopic; videos: VideoEntry[]; onPlay(v: VideoEntry): void }) {
  const list = videosForTopic(videos, topic)
  if (list.length === 0) return null
  return (
    <p className="watch-how">
      {list.map(v => (
        <button key={v.id} type="button" className="link-btn" aria-label={`Watch how: ${v.title}`} onClick={() => onPlay(v)}>
          ▶ Watch how{list.length > 1 ? `: ${v.title}` : ''}
        </button>
      ))}
    </p>
  )
}

export function HelpPanel({ version, videos = [], captions = true, onClose }: Props) {
  const [playing, setPlaying] = useState<VideoEntry | null>(null)
  const [notes, setNotes] = useState(false)
  const panel = useRef<HTMLDivElement>(null)
  const [saving, setSaving] = useState(false)
  const [saved, setSaved] = useState<{ error: boolean; text: string } | null>(null)
  const savePdf = async () => {
    if (!panel.current) return
    setSaving(true)
    setSaved(null)
    try {
      const result = await window.bible.control.saveHelpPdf(helpDocument(panel.current))
      if (result.kind === 'error') setSaved({ error: true, text: `Could not save Help. ${result.message}` })
      else if (result.kind === 'saved')
        setSaved({ error: false, text: `Saved ${result.fileName}.${result.openError ? ` It could not be opened: ${result.openError}` : ''}` })
    } catch (e) {
      setSaved({ error: true, text: `Could not save Help. ${(e as Error).message}` })
    } finally {
      setSaving(false)
    }
  }
  const closeNotes = useCallback(() => setNotes(false), [])
  const watch = (topic: HelpTopic) => <WatchHow topic={topic} videos={videos} onPlay={setPlaying} />
  return (
    <div
      className="help-overlay"
      role="dialog"
      aria-modal="true"
      aria-label="Help"
      onClick={e => {
        if (e.target === e.currentTarget) onClose()
      }}
    >
      {/* The notes take the Help text's place; it stays mounted, so Back returns to the same spot. */}
      {notes && (
        <div className="help-panel">
          <ReleaseNotes version={version} onBack={closeNotes} />
        </div>
      )}
      <div className="help-panel" hidden={notes} ref={panel}>
        <h2>Help</h2>
        <p className="muted">
          Bible Display — version {version}
          <br />© 2026 Landmark Missionary Baptist Church of Banning CA. Free to install, use, and share; may not be sold.
          See LICENSE.txt. The King James Version text is in the public domain. The maps have their own terms: see MAPS-LICENSE.txt.
        </p>
        <button type="button" className="btn" onClick={() => setNotes(true)}>
          Release notes
        </button>{' '}
        <button type="button" className="btn" disabled={saving} title="Read or print Help in its own window" onClick={() => void savePdf()}>
          {saving ? 'Saving…' : 'Save as PDF…'}
        </button>
        <div data-screen-only role="status">
          {saved && <p className={saved.error ? 'error-text' : 'muted'}>{saved.text}</p>}
        </div>
        <button type="button" className="icon-btn help-close" aria-label="Close help" autoFocus onClick={onClose}>
          ✕
        </button>

        <HelpIndex onReleaseNotes={() => setNotes(true)} />

        <details open data-screen-only>
          <summary>
            <h3>Videos</h3>
          </summary>
          {videos.length === 0 ? (
            <p className="muted">Videos aren&apos;t included in this copy.</p>
          ) : (
            <ul className="help-videos">
              {videos.map(v => (
                <li key={v.id}>
                  <button type="button" className="link-btn" onClick={() => setPlaying(v)}>
                    ▶ {v.title}
                  </button>{' '}
                  <span className="muted">{formatLength(v.seconds)}</span>
                </li>
              ))}
            </ul>
          )}
        </details>

        <h3>The window</h3>
        {watch('window')}
        <p>
          <strong>Find</strong> on the left has Browse, Search and My Work (your lesson, Recent, reading plan and memory
          verses). The middle is for reading.{' '}
          <strong>Study</strong> on the right has Strong&apos;s. Click a section&apos;s name to open or close it, and « or »
          to fold a whole column away. <strong>Roll up all</strong>, at the top of a column, folds all its sections to their names;{' '}
          <strong>Open again</strong> opens the ones you had open. <strong>Dark</strong> and <strong>Light</strong> change the look of this window only. Drag
          the edge between a side column and the text to make the column wider or narrower (or click the edge and use ← →);
          double-click it for the standard width. The widths are remembered.
        </p>
        <p>
          Put the sections of the Find and Study columns in the order you like: drag a section by its name, and a line shows where it will
          land. Or right-click its name and choose <strong>Move up</strong> or <strong>Move down</strong>;{' '}
          <strong>Put sections back in the usual order</strong> undoes it all for that
          column. A section stays in its own column. The order is remembered.
        </p>
        <p>
          Make the words of one section larger or smaller: hold <kbd>Ctrl</kbd> and turn the mouse wheel over it (or pinch on a
          touchpad). Or right-click its name and choose <strong>Larger text</strong>, <strong>Smaller text</strong> or{' '}
          <strong>Usual size</strong>. Each section keeps its own size, in its own window too. Over the text in the middle,{' '}
          <kbd>Ctrl</kbd> and the wheel change the reading text. None of this changes what the class sees, and the Display section
          stays as it is, because it is a picture of the display.
        </p>
        <p>
          Any section can also open in its own window: see <strong>Pop-out windows</strong>.
        </p>

        <h3>Pop-out windows</h3>
        <p>
          Click <strong>{'\u29c9'}</strong> beside a section&apos;s name (Browse, Search, My Work, Display, Maps, Strong&apos;s,
          Cross-references, Notes, Commentary, Dictionary or Topics) to open it in its own window, for example Commentary on another screen. It works
          just as in the column: it follows the verse you click, and its buttons still change the passage or the display.
        </p>
        <p>
          Where the section was, the column says <strong>In its own window</strong>. <strong>Show</strong> brings that window
          to the front; <strong>Bring back</strong>, or closing the window, puts the section back in the column. The windows
          stay in front of the study window and minimize with it.
        </p>
        <p>
          Bible Display remembers which sections were in their own windows and where, and opens them there next time. A
          window never reopens on the monitor or projector the display is using: if its place is gone it opens beside the
          study window. The Display section has its window only while you present.
        </p>
        {watch('popouts')}

        <h3>Reading</h3>
        {watch('reading')}
        <p>
          <strong>Chapter</strong> shows the whole chapter with your selected verses marked in blue;{' '}
          <strong>Selected verses</strong> shows only those verses. The ‹ and › buttons open the chapters before and after.
          Moving around never changes what you have selected.
        </p>
        <p>
          The selected passages are listed above the text: click one to go to it, or ✕ to remove it. Click a verse number to
          select that verse; <kbd>Ctrl+click</kbd> adds or removes verses, and <kbd>Shift+click</kbd> selects a range.
        </p>

        <h3>Comparing translations</h3>
        {watch('compare')}
        <p>
          <strong>Compare</strong>, above the text, puts other translations beside the King James Version, each verse level with its
          partners: the American Standard Version (1901), the World English Bible and the Berean Standard Bible.
        </p>
        <ul>
          <li>
            Click <strong>Compare</strong> and tick the ones you want. Untick <strong>Show other translations</strong> to go back
            to the King James Version alone; tick it again to bring the same ones back. Your ticks are remembered.
          </li>
          <li>
            With <strong>The class sees them too</strong> ticked, the display shows the same columns: at once with{' '}
            <strong>Follow</strong> ticked, or when you click <strong>Send to display</strong>. Untick it to compare on your own. One
            other translation is easiest to read from the back of the room.
          </li>
          <li>
            Strong&apos;s, highlights, notes, search, audio and printing work with the King James Version. In the other columns you can
            drag over words and copy them.
          </li>
          <li>
            Where a translation leaves a verse out, its place says &ldquo;Not in this translation&rdquo;.{' '}
            <strong>Verses not in a translation…</strong>, in the same menu, lists them all. Click one to open its chapter.
          </li>
        </ul>
        <p className="muted">
          All three are in the public domain and come from eBible.org; see TRANSLATIONS-SOURCES.txt beside the program. &ldquo;World
          English Bible&rdquo; is a trademark of eBible.org. Only its text marks the words of Jesus in red, as the King James Version
          here does.
        </p>

        <h3>Typing verses</h3>
        {watch('typing')}
        <p>Type a reference and press Enter or Show. Its chapter opens with the verses selected. Examples:</p>
        <ul>
          <li>
            <code>jn 3:16</code>
          </li>
          <li>
            <code>jn 1:3-5</code>
          </li>
          <li>
            <code>ps 23</code> (whole chapter)
          </li>
          <li>
            <code>jn 1:50-2:3</code>
          </li>
          <li>
            <code>jn 3:16, 18</code> (same chapter)
          </li>
          <li>
            <code>jude 5</code>
          </li>
          <li>
            <code>luke 1:18..</code> (verse 18 to the end of the chapter)
          </li>
          <li>
            <code>ps 23.1.3.4</code> (verses 1, 3 and 4 of Psalm 23)
          </li>
          <li>
            <code>lk 1.1..5.7..</code> (verses 1 to 5, then 7 to the end of the chapter: <code>..</code> between two
            numbers is a range)
          </li>
          <li>
            Lists with commas or semicolons: <code>jn 1:3-5, mk 3:1-3; luke 1:2</code>
          </li>
        </ul>
        <p>
          A period works like a colon: <code>gen 1.1</code>.
        </p>
        <p>
          Rest of a chapter: add <code>..</code> after a verse to show it through the last verse of that chapter.{' '}
          <code>luke 1:18..</code> or <code>luke 1.18..</code> shows Luke 1:18-80; <code>jn 3:16, 30..</code> shows
          John 3:16 and John 3:30-36; <code>jude 20..</code> works for one-chapter books. The <code>..</code> needs a
          starting verse — <code>luke 1..</code> is incomplete (use <code>luke 1</code> for the whole chapter).
        </p>
        <p>
          Books: full names, 3-letter codes (<code>gen</code>, <code>mar</code>, <code>joh</code>), short forms
          (<code>jn</code>, <code>mk</code>, <code>ps</code>), numbered books (<code>1 john</code>, <code>1jn</code>
          ), or any unique start of a name.
        </p>
        <p>
          Type-ahead: start a book name, ↑/↓ to choose, Tab or Enter to accept, Esc to close. Bad parts are
          underlined with the reason; good parts still show.
        </p>

        <h3>Keyboard shortcuts</h3>
        {watch('shortcuts')}
        <ul>
          <li>
            <kbd>Enter</kbd> = Show
          </li>
          <li>
            <kbd>Esc</kbd> = Clear (empty the box and the selected verses; the chapter stays open). While presenting, Esc leaves you
            out of the verse box so N, P and B keep working; press Esc again to go into the box.
          </li>
          <li>
            <kbd>Shift</kbd>+<kbd>Esc</kbd> = back to the verse box to add more verses: nothing is cleared, and the cursor is after what is
            already there. Type a comma and the next reference, then press <kbd>Enter</kbd>.
          </li>
          <li>
            <kbd>Ctrl</kbd>+<kbd>Enter</kbd> = send the selected verses to the display
          </li>
          <li>
            <kbd>T</kbd> = the teacher view, while presenting; in it, <kbd>Esc</kbd> = back, and <kbd>/</kbd> = back to the verse box
          </li>
          <li>
            <kbd>B</kbd> = Blank / unblank the display
          </li>
          <li>
            <kbd>Ctrl</kbd>+<kbd>B</kbd> / <kbd>Ctrl</kbd>+<kbd>U</kbd> = bold / underline the words you dragged over
          </li>
          <li>
            <kbd>PgUp</kbd>/<kbd>PgDn</kbd> = scroll the reading pane a page
          </li>
          <li>
            <kbd>N</kbd> / <kbd>P</kbd> = next / previous lesson step (and <kbd>PgDn</kbd> / <kbd>PgUp</kbd> while presenting a lesson)
          </li>
          <li>
            <kbd>↑</kbd>/<kbd>↓</kbd> = scroll a little
          </li>
          <li>
            <kbd>Home</kbd>/<kbd>End</kbd> = top/bottom
          </li>
          <li>
            <kbd>Ctrl</kbd> + / <kbd>Ctrl</kbd> − = bigger/smaller reading text
          </li>
          <li>
            <kbd>F1</kbd> = this help
          </li>
          <li>
            <kbd>Ctrl</kbd>+<kbd>F</kbd> = search
          </li>
          <li>
            <kbd>Ctrl</kbd>+<kbd>Space</kbd> = play or pause the chapter&apos;s audio
          </li>
          <li>
            <kbd>Ctrl</kbd>+<kbd>C</kbd> = copy, <kbd>Ctrl</kbd>+<kbd>X</kbd> = cut, <kbd>Ctrl</kbd>+<kbd>V</kbd> = paste
          </li>
        </ul>
        <p>
          Note: B, N, P, arrows, Home/End and Ctrl+Space work when the cursor is not in a text box. Ctrl+Enter and B work only while
          presenting.
        </p>

        <h3>Copy and paste</h3>
        <ul>
          <li>
            Drag over words in the reading pane, Strong&apos;s, Cross-references, Notes, Commentary, Dictionary or Topics, then press <kbd>Ctrl</kbd>+<kbd>C</kbd> or
            right-click and choose <strong>Copy</strong>. Paste into Word, an email or a lesson note with <kbd>Ctrl</kbd>+<kbd>V</kbd>.
          </li>
          <li>
            Whole verses: select them, then press <kbd>Ctrl</kbd>+<kbd>C</kbd> with no words dragged over and the cursor out of the text
            boxes, or right-click the text and choose <strong>Copy verses</strong>. The reference and verse numbers come too. With no verses
            selected the menu has <strong>Copy chapter</strong>.
          </li>
          <li>
            A whole section: right-click in Strong&apos;s, Cross-references, Notes, Commentary, Dictionary or Topics and choose <strong>Copy all</strong>. Cross-references
            copies the ones listed, so choose <strong>Show all</strong> first to get every one.
          </li>
          <li>In a box you type in, right-click for Cut, Copy and Paste.</li>
        </ul>

        <h3>Lessons and the Recent list</h3>
        {watch('lessons')}
        <p>
          A lesson is a list of passages, maps and slides to step through in class, each with a private note that only you see. Open My Work in
          the Find column and choose <strong>Lesson</strong>.
        </p>
        <ul>
          <li>
            <strong>Building one:</strong> while you read, <strong>Add to lesson</strong> (at the top of the reading pane, or in its
            right-click menu) adds the selected verses, or the open map just as it is zoomed. Drag a step to move it; right-click it to
            add a note or delete it; click a note to change it; double-click the title to rename the lesson.
          </li>
          <li>
            <strong>Files:</strong> <strong>Save</strong> keeps a lesson as a <code>.txt</code> file you can open in Notepad, email, or
            share in a Drive folder. A lesson with pictures in its slides is saved as one <code>.lesson</code> file with the pictures
            inside. <strong>Open…</strong> opens both kinds; old verse lists open as lessons, one step per line. The open
            lesson is kept when you close the app; a • after its title means it has changes you have not saved.
          </li>
          <li>
            <strong>The format:</strong> <code>Lesson: The Exodus</code> on the first line, then one step per line: a reference such
            as <code>ex 14:21-31</code>, or <code>map: The Exodus and Conquest of Canaan</code>. A line starting with{' '}
            <code>&gt;</code> is the note for the step above it. Lines starting with <code>#</code> are ignored. Saving from the app
            keeps only the handout&apos;s own <code>#handout</code> lines, no other # lines or blank lines.
          </li>
          <li>
            <strong>Export…</strong> saves the lesson as a Word document or a PDF: the title, each passage with its verses, each map
            as a picture (zoomed as you saved it), and your notes. Untick <strong>Include my notes</strong> for a handout for the
            class. <strong>Open it when saved</strong> opens the file in Word or your PDF reader. Steps marked ⚠ appear as
            &quot;not found&quot;.
          </li>
          <li>
            <strong>Teaching:</strong> click a step, or press <kbd>N</kbd> for the next step and <kbd>P</kbd> for the one before.
            While presenting, the step goes to the display at once, even with Follow off. A strip above the text shows where you are
            (Step 3 of 8) and the step&apos;s note; the class never sees it. With a presentation clicker, Page Down / Page Up step through
            a lesson while presenting (you can turn this off in Settings).
          </li>
        </ul>
        <p>
          <strong>Recent</strong> keeps the last 50 things you typed and showed, or selected in Browse (verses you add to a
          selection stay on one line). Click a line to open it; <kbd>Ctrl+click</kbd> and{' '}
          <kbd>Shift+click</kbd> select several; right-click (or Delete) deletes the selected lines. <strong>Clear list</strong> empties
          all of Recent (it asks first, since it can&apos;t be undone).
        </p>
        <p>
          <strong>Save list…</strong> and <strong>Open list…</strong> are here too; you can also right-click anywhere in Recent for them.
          Save list… keeps all of Recent as a <code>.txt</code> file, one line per entry. Open list… puts a saved list in place of what
          is in Recent (it asks first), and nothing goes to the class until you click a line. Recent holds 50 entries, so only the
          first 50 of a longer list are opened. Lesson&apos;s <strong>Open…</strong> can open a saved list too, as a lesson.
        </p>

        <h3>Your own slides</h3>
        {watch('slides')}
        <p>
          A lesson can also hold slides of your own, between the verses and maps: a question, an outline, a photo, or slides you
          already have from another program.
        </p>
        <ul>
          <li>
            <strong>New slide…</strong> in the Lesson tab: type a heading and your points, one to a line. Choose a picture, paste one
            with <kbd>Ctrl</kbd>+<kbd>V</kbd> or drop one in, and choose where it goes. The words shrink to fit. Right-click a slide
            and choose <strong>Edit slide…</strong> to change it.
          </li>
          <li>
            <strong>Show one point at a time:</strong> the class sees the heading first, and each <kbd>N</kbd> (or Next, or your
            clicker) shows one more point. <kbd>P</kbd> takes one away.
          </li>
          <li>
            <strong>Add slides from a file…</strong> brings in slides you already have. Choose a PowerPoint file, a PDF, or all the
            pictures (PNG or JPEG) at once. Each slide becomes a step. Their words cannot be changed here, and sound, video and
            animations do not play.
          </li>
          <li>
            <strong>PowerPoint files</strong> need PowerPoint on this computer, but only to add them. Your PowerPoint notes become the
            private note of each step, and hidden slides are left out. If you change the file later, add it again. Without PowerPoint,
            or with another slide program, save the slides there as a PDF and add that.
          </li>
          <li>
            <strong>Sharing:</strong> another teacher needs version 0.1.44 or later to open a lesson with slides.
          </li>
          <li>
            <strong>Export…</strong> prints every slide. In <strong>Handout…</strong>, tick <strong>Include slides</strong> to give
            them to the class.
          </li>
        </ul>
        <p>
          PDF files are read with PDF.js by Mozilla. See PDFJS-LICENSE.txt.
        </p>

        <h3>Memory verses</h3>
        {watch('memory')}
        <p>
          The <strong>Memory</strong> tab in My Work keeps the verses you want to learn by heart. You can practice alone or with the class.
        </p>
        <ul>
          <li>
            Select a verse or a passage of up to 12 verses, then click <strong>Add these verses</strong>. You can also right-click a
            verse and choose <strong>Add to memory verses</strong>.
          </li>
          <li>
            Click <strong>Practice</strong>, then <strong>Hide more</strong> to take away a few more words each time. Left and Right
            arrow, or a clicker&apos;s Page Up and Page Down, go back and hide more.
          </li>
          <li>
            Say the verse, check it, then click <strong>I knew it</strong> or <strong>Not yet</strong>. A verse you know comes back after
            1 day, then 3 days, 1 week, 2 weeks, 1 month, 2 months and 4 months. One you do not know comes back tomorrow.
          </li>
          <li>
            <strong>Practice with the class</strong> puts the passage on the display while you are presenting. The class sees the
            blanks; you see every word. Up and Down arrow scroll the display. <strong>Finish</strong> puts back what was there before.
          </li>
          <li>
            <strong>Print cards…</strong> saves the verses you tick as cards to cut out, as Word or PDF.
          </li>
        </ul>
        <h3>Yearly reading plan</h3>
        {watch('plan')}
        <p>
          The <strong>Plan</strong> tab in My Work takes you through the whole Bible in a year, about 11 minutes a day.
        </p>
        <ul>
          <li>
            Choose the order, the day to start on and, if you like, a free day each week, then <strong>Start plan</strong>. With
            the Old and New Testament together, long New Testament chapters are read over two days.
          </li>
          <li>
            Already reading somewhere? Choose <strong>Genesis to Revelation</strong> and type the place in <strong>Begin at</strong>,
            for example <em>ex 12</em> or <em>ex 12:14</em>. The first reading starts there and the plan goes on to the end of
            Revelation. The days are about as long as in a full plan, so it takes less than a year.
          </li>
          <li>
            Click a reading to open it and hear it. The audio goes on through the rest of that day&apos;s readings, and the reading
            window goes along; then it stops. Click the second reading to start there. Where only some verses of a chapter are
            listed, only those are played, which needs a recording with verse times. Readings without a recording are skipped.
          </li>
          <li>
            To read without the audio, right-click the reading and choose <strong>Open without playing</strong>. If no audio is set
            up, a click just opens it.
          </li>
          <li>
            Opening another chapter ends the day&apos;s audio. Only you see the readings: the display does not change unless{' '}
            <strong>Follow audio</strong> is ticked. Tick <strong>Read</strong> when you are done.
          </li>
          <li>
            If you fall behind, <strong>Move the unread days to start today</strong> gives them new dates. The plan then ends later.
          </li>
          <li>
            <strong>Edit plan…</strong> changes your free day, or the day to go on from, for example after a holiday. The readings you
            have not done yet get new dates; the readings themselves and your ticks stay. Until you change something else,{' '}
            <strong>Undo</strong> takes it back. For another order or starting place, use <strong>New plan…</strong>, which clears
            your ticks.
          </li>
          <li>
            <strong>Print plan…</strong> saves the whole year as a Word or PDF file to print, with an empty box beside each
            reading. Your own ticks are never printed. You can print a plan without starting it.
          </li>
        </ul>
        <h3>Student handouts</h3>
        {watch('handouts')}
        <p>
          <strong>Handout…</strong> in the Lesson tab makes a page to print for the class from the open lesson: its verses with
          blanks to fill in, and your own questions.
        </p>
        <ul>
          <li>
            Click a word to leave it blank, and click it again to bring it back. <strong>Suggest blanks</strong> picks some for
            you (Few, Some or Many) and never takes yours away. <strong>Leave whole</strong> prints a passage without blanks.
          </li>
          <li>
            <strong>Add question</strong> under a passage, a map or the whole lesson. Choose how many lines it gets to write on.
            An answer you type is only on your answer sheet.
          </li>
          <li>
            <strong>Word list</strong> prints the missing words in mixed-up order. Turn it off for a harder handout.
          </li>
          <li>
            <strong>Save handout…</strong> saves the students&apos; page and <strong>Save answer sheet…</strong> yours, each as
            its own Word or PDF file. Your notes are on neither.
          </li>
          <li>
            The blanks and questions are part of the lesson: <strong>Save</strong> the lesson to keep them. A version before
            0.1.35 can open that lesson, but leaves them out if it saves it.
          </li>
        </ul>
        <h3>Search</h3>
        {watch('search')}
        <p>
          Press <kbd>Ctrl</kbd>+<kbd>F</kbd> or open Search in the Find column and type. Results appear as you type, with the
          matching words in bold. Click a result to open it; <kbd>Ctrl+click</kbd> and <kbd>Shift+click</kbd> select
          several; <kbd>Enter</kbd> opens the selected results (or the first). <kbd>Esc</kbd> clears the search.
        </p>
        <ul>
          <li>
            <b>All words</b>: every word, in any order. <code>&quot;still waters&quot;</code> in quotes is a phrase;{' '}
            <code>faith*</code> also finds faithful.
          </li>
          <li>
            <b>Exact phrase</b>: the words in order; the first and last can be partial (<code>still wat</code>).
          </li>
          <li>
            <b>Any word</b>: verses with at least one of the words.
          </li>
          <li>
            <b>Regex</b>: a pattern, for searches the others can&apos;t do. See the next section.
          </li>
        </ul>
        <p>
          The second list limits the search to the Old or New Testament, the Gospels, or one book. In the verse box,{' '}
          <code>?still waters</code> searches for words and <code>/still\s+wat/</code> searches with a regex.
        </p>

        <h3>Regex searches, step by step</h3>
        {watch('regex')}
        <p>
          A regex (short for “regular expression”) is a search with a few symbols that mean “anything”, “or” and “only the
          whole word”. You don&apos;t need it for everyday searches: <b>All words</b> and <b>Exact phrase</b> do most of the
          work.
        </p>
        <ol>
          <li>
            Press <kbd>Ctrl</kbd>+<kbd>F</kbd> and choose <b>Regex</b> in the first list under the search box.
          </li>
          <li>
            Type <code>faith.*love</code>. The <code>.*</code> means “anything in between”, so this finds verses where love
            comes after faith.
          </li>
          <li>
            Now use your own words: <code>faith.*works</code>, <code>seek.*find</code>, <code>ask.*receive</code>.
          </li>
        </ol>
        <p>The symbols you will use most:</p>
        <table className="help-table">
          <thead>
            <tr>
              <th>Symbol</th>
              <th>What it means</th>
            </tr>
          </thead>
          <tbody>
            {REGEX_PARTS.map(([symbol, meaning]) => (
              <tr key={symbol}>
                <td>
                  <code>{symbol}</code>
                </td>
                <td>{meaning}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Examples to try. Type one as it is, then change the words to your own:</p>
        <table className="help-table">
          <thead>
            <tr>
              <th>Type this</th>
              <th>It finds</th>
              <th>In the whole Bible</th>
            </tr>
          </thead>
          <tbody>
            {REGEX_EXAMPLES.map(e => (
              <tr key={e.pattern}>
                <td>
                  <code>{e.pattern}</code>
                </td>
                <td>{e.finds}</td>
                <td>
                  {e.verses} verses, such as {e.such}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <p>Good to know:</p>
        <ul>
          <li>Capital letters don&apos;t matter, but spaces do: type one space between words.</li>
          <li>
            It looks at one verse at a time, so it can&apos;t find words that are in two different verses.
          </li>
          <li>
            Use the King James spelling: <code>neighbour</code>, <code>Saviour</code>, <code>loveth</code>.
          </li>
          <li>
            The <code>*</code> works differently here. In All words, <code>faith*</code> finds faithful; in Regex, type{' '}
            <code>faith\w*</code>.
          </li>
          <li>
            The backslash <code>\</code> is usually the key above Enter. It is not the same as <code>/</code>.
          </li>
          <li>
            “Invalid pattern” usually means a <code>(</code> or <code>[</code> has no partner. Add the missing{' '}
            <code>)</code> or <code>]</code>.
          </li>
          <li>Too many results? Choose one Testament, the Gospels or one book in the second list.</li>
        </ul>

        <h3>Browse</h3>
        {watch('browse')}
        <p>
          Browse lists Books, Chapters, and Verses. Click a book or a chapter to read it; this does not change the selected
          verses. Click a verse to select it. <kbd>Ctrl+click</kbd> adds or removes verses (even in other chapters or books);{' '}
          <kbd>Shift+click</kbd> selects the range from the last verse you clicked; <kbd>Ctrl</kbd>+<kbd>Shift</kbd>+click
          adds that range. Double-click a chapter to select all of it. Selected verses are highlighted here however you chose
          them, and a dot marks the books and chapters that contain them.
        </p>

        <h3>Highlight words</h3>
        {watch('highlights')}
        <p>
          Highlight: drag across words in the reading pane, then pick a color in the toolbar that pops up under them, or choose
          your own and click Apply color. <strong>Remove all</strong> clears the selected part. Highlights are saved. In the reading pane
          the letters take the color, in a shade that is easy to read, with a soft marker of it behind them; on the display the letters have the exact color. Highlights on
          verses that are on the display appear there at once.
        </p>
        <p>
          <strong>B</strong> makes the words bold and <strong>U</strong> underlines them (or press <kbd>Ctrl</kbd>+<kbd>B</kbd> or{' '}
          <kbd>Ctrl</kbd>+<kbd>U</kbd>), with or without a color. The words stay selected, so you can add the other one or a color.
          Click it again to take it off. The class sees them too. They are not printed or exported.
        </p>

        <h3>Strong&apos;s concordance</h3>
        {watch('strongs')}
        <p>
          Click a word in the reading pane to see its Strong&apos;s Hebrew or Greek entry in the Study column (the original
          word, pronunciation, derivation, definition, and KJV renderings). Click a number such as H430 in an entry to open it;
          Back returns. To put the entry on the display too, tick <strong>Show on display</strong>: it is sent with the verses
          and appears in a band under them, with the word tinted.
        </p>
        <p>
          <strong>Word study:</strong> above the entry, click <strong>Used in 106 verses</strong> to list every verse that has that
          Hebrew or Greek word. The list opens below the entry; <strong>Hide</strong> closes it.
        </p>
        <ul>
          <li>
            <strong>Translated</strong> shows how the KJV translates it and how many times, such as <strong>charity 28</strong>.
            Click one to list only those verses; click it again for all of them. <strong>other</strong> is small words, such as
            “the”, that are part of a phrase.
          </li>
          <li>The box below it narrows the list to a testament, the Gospels or one book.</li>
          <li>
            Click a verse to open it, or <strong>+</strong> to add it to the selection. The choice in Settings for a
            cross-reference applies here too.
          </li>
          <li>
            Long lists start with 200 verses; <strong>Show more</strong> adds the next 200. <strong>{'\u29c9'}</strong> beside
            Strong&apos;s gives the list its own window.
          </li>
          <li>The class sees only the verses you send, not the list. Counts can differ a little from other Bible programs.</li>
        </ul>

        <h3>Cross-references</h3>
        {watch('crossrefs')}
        <p>
          The <strong>Cross-references</strong> section lists verses related to the verse whose number you last clicked (or the
          first verse you showed). They are ranked by the votes of OpenBible.info&apos;s users, so the strongest links come first; the
          first 10 are listed and <strong>Show all</strong> lists the rest.
        </p>
        <ul>
          <li>
            Click a reference to show it instead of the selected verses, the way a search result is shown. With Follow on it goes
            to the display at once; the list stays on the verse you started from.
          </li>
          <li>
            <strong>+</strong> adds it to the selection, so you can present it next to the verse you started from. In{' '}
            <strong>Settings</strong> you can make a click add it instead; the <strong>+</strong> buttons are then hidden.
          </li>
        </ul>
        <p className="muted">Cross references: OpenBible.info, licensed under CC BY 4.0.</p>

        <h3>Notes on verses</h3>
        {watch('notes')}
        <p>
          The <strong>Notes</strong> section keeps your own notes on a verse or a passage. Right-click a verse and choose{' '}
          <strong>Add note…</strong>, or click a verse and then <strong>Add note</strong>. If the verse is in a passage you have
          selected, the note is on the whole passage; <strong>Only</strong> beside it narrows it to the verse. A small ✎ marks
          the verse where a note starts: click it to see the note.
        </p>
        <ul>
          <li>Notes save by themselves. Click a note to change it; Esc or a click elsewhere finishes.</li>
          <li><strong>Delete</strong> removes a note, and <strong>Undo</strong> brings it back.</li>
          <li>
            A reference in a note, such as Romans 5:8 or Romans 8, is a link. It opens the way <strong>Settings</strong> says a
            cross-reference does.
          </li>
          <li><strong>All notes</strong> lists every note in Bible order, with a search box.</li>
          <li>Your notes are private: they are never on the display, or in anything you print or export.</li>
        </ul>
        <p>
          <strong>Keep a copy.</strong> Under <strong>All notes</strong>, <strong>Save all notes…</strong> writes them to a text
          file, and <strong>Bring in notes…</strong> adds the ones you do not have from such a file; it never changes or deletes a
          note. The app also makes a copy each day you use it and keeps the last 10 (<strong>Automatic copies</strong>), but those
          are on this computer, so save a copy to a USB stick or OneDrive too.
        </p>

        <h3>Commentary</h3>
        {watch('commentary')}
        <p>
          The <strong>Commentary</strong> section shows the notes on the verse you last clicked or showed (the same verse as
          Cross-references). Choose <strong>JFB</strong> (Jamieson, Fausset and Brown: short notes on most verses) or{' '}
          <strong>Matthew Henry</strong> (his Concise Commentary: one note on a group of verses). Each note says which verses it
          covers. The commentary is for you; it never goes to the display.
        </p>
        <p>
          The buttons above the notes are your <strong>Online resources</strong>, such as Guzik (Enduring Word) and Chuck Smith
          (Blue Letter Bible). They open in your web browser at the chapter of that verse, so they need the internet. Add your
          own in <strong>Settings</strong>.
        </p>
        <p className="muted">
          Both commentaries are in the public domain; see COMMENTARY-SOURCES.txt beside the program.
        </p>

        <h3>Bible dictionary</h3>
        {watch('dictionary')}
        <p>
          The <strong>Dictionary</strong> section says who a person was, where a place was, or what a thing such as an ephah is.
          Click a word in the text: if there is an article on it, it is shown there. Or right-click the word and choose{' '}
          <strong>Look up</strong>, which opens the section too, or type a name in its box.
        </p>
        <ul>
          <li>
            Choose <strong>Easton&apos;s</strong> or <strong>Smith&apos;s</strong>. If only the other has the article, you see that one,
            and it says so. Above it is what a name means, from Hitchcock.
          </li>
          <li>
            Verses in an article open the way <strong>Settings</strong> says a cross-reference does. Links to other articles open
            here, and <strong>Back</strong> returns.
          </li>
          <li>Several people can have one name: the article covers them all, or <strong>Also</strong> lists the others.</li>
          <li>
            These are books from the 1800s. Some history is out of date, and each has its author&apos;s views, for example on
            baptism. The name of the dictionary is always under the article.
          </li>
          <li>The dictionary is for you; it never goes to the display.</li>
        </ul>
        <p className="muted">Easton, Smith and Hitchcock are in the public domain; see DICTIONARY-SOURCES.txt beside the program.</p>

        <h3>Topics</h3>
        {watch('topics')}
        <p>
          The <strong>Topics</strong> section finds verses by subject, such as forgiveness, even where they do not use the word. Type a
          subject in its box and choose <strong>Nave&apos;s</strong> or <strong>Torrey&apos;s</strong>. If only the other has the subject, you see
          that one, and it says so.
        </p>
        <ul>
          <li>
            <strong>Subjects for</strong> the verse you clicked lists what both books have it under. Click one to open it at that verse.
          </li>
          <li>
            Click <strong>▸</strong> beside a point to read its verses, or rest the mouse on a reference. Clicking a reference opens it the way{' '}
            <strong>Settings</strong> says a cross-reference does.
          </li>
          <li>
            <strong>+</strong> beside a point adds all its verses to the selection, ready to present or put in a lesson. It asks first when there
            are more than 25, and is not there for more than 100.
          </li>
          <li>A long subject opens with its headings folded: click <strong>Show points</strong>, which says how many there are.</li>
          <li>These are older books, and each has its author&apos;s views, for example on baptism. The name of the book is always at the bottom.</li>
          <li>Topics are for you; only the verses you present go to the display.</li>
        </ul>
        <p className="muted">Both books are in the public domain; see TOPICS-SOURCES.txt beside the program.</p>

        <h3>Harmony of the Gospels</h3>
        {watch('harmony')}
        <p>
          The <strong>Harmony</strong> section in Study lists the life of Christ in order, and shows what Matthew, Mark, Luke and John
          each tell of an event, side by side.
        </p>
        <ul>
          <li>
            Click <strong>Harmony</strong> to open the section. The events of the chapter you are reading are at the top. Search for
            words, such as <code>good samaritan</code>, or a reference, such as <code>mk 6:41</code>.
          </li>
          <li>
            Double-click an event to open it. You can also right-click a verse in the Gospels and choose{' '}
            <strong>Show in harmony</strong>.
          </li>
          <li>
            Untick a Gospel to leave it out. <strong>Previous event</strong> and <strong>Next event</strong> go through the life of
            Christ. Click a reference, or a verse number, to open its chapter.
          </li>
          <li>
            While presenting, the class sees the ticked accounts side by side: at once with <strong>Follow</strong> ticked, or when you
            click <strong>Send to display</strong>. Two accounts are easier to read from the back of the room than four.
          </li>
          <li>
            <strong>Add to lesson</strong> adds each ticked account as a step of its own.
          </li>
        </ul>
        <p>
          The order is that of A. T. Robertson&apos;s <em>A Harmony of the Gospels</em> (1922). Others put some events in a different
          order.
        </p>

        <h3>Maps</h3>
        {watch('maps')}
        <p>
          The <strong>Maps</strong> section in the Study column has 81 Bible maps. While you read a chapter that has maps,
          they are listed first, under <strong>For</strong> and the chapter&apos;s name. Below them are all the maps by period;
          type in the box to find one by name.
        </p>
        <ul>
          <li>
            Click a map to see a small picture of it. <strong>Open</strong>, or a double-click, opens it in a tab beside the
            chapter in the reading pane.
          </li>
          <li>
            Turn the mouse wheel to zoom and drag to move around. + and − zoom too, and ⤢ shows the whole map. Click the
            chapter&apos;s tab, or press Esc, to go back to the text; ✕ closes the map.
          </li>
          <li>
            While presenting, <strong>Send to display</strong> sends what is in front of you: the map just as you see it, or
            the selected verses. <strong>Show on display</strong> opens a map and sends it at once. With Follow on, the
            display moves with you.
          </li>
          <li>
            While a map is on the display, the scroll (▲ ▼) and text-size (A− A+) buttons are greyed out.
          </li>
        </ul>
        <p className="muted">
          The Biblica maps are © 2019 Biblica, Inc., under CC BY-SA 4.0. The maps from G. A. Smith&apos;s atlas (1915) are in
          the public domain. See MAPS-LICENSE.txt.
        </p>

        <h3>Listening to the Bible</h3>
        {watch('audio')}
        <p>
          The bar at the bottom of the reading pane reads the chapter you are reading aloud. The sound comes from this computer,
          never from the display, and the display does not change.
        </p>
        <ul>
          <li>
            <strong>Set up audio…</strong> (or <strong>⚙</strong>) opens Audio settings. <strong>Download</strong> fetches the
            free LibriVox reading, read by Michael Armenta (2.9 GB), once into a folder you choose; after that it works without
            the internet. If the download stops, press it again: the files already downloaded are kept, and the file that was cut
            off starts again.
          </li>
          <li>
            The LibriVox reading leaves out Exodus 22, 2 Chronicles 4 and 8, and Job 14. For those the bar says so, and
            Auto-continue stops there; a recording of your own still plays.
          </li>
          <li>
            <strong>My recordings</strong>: choose a folder of chapter recordings you own, one MP3 per chapter, named like{' '}
            <code>Genesis 01.mp3</code>, <code>Psalm 023.mp3</code> or <code>Jude.mp3</code>, and give them a name, such as
            Scourby. Files that could not be matched to a chapter are listed there.
          </li>
          <li>
            <strong>Preferred voice</strong>: when it has no recording of a chapter, the other voice reads it, and the bar says
            so.
          </li>
          <li>
            <strong>▶</strong> / <strong>⏸</strong> or <strong>Ctrl+Space</strong> plays and pauses. Drag the bar to jump.
            The speed button steps through 0.75×, 1×, 1.25× and 1.5×.
          </li>
          <li>
            <strong>Volume</strong>: click <strong>🔊</strong> and drag the slider up or down (the mouse wheel and the ↑ ↓ keys work
            too). The button under the slider mutes, and brings the sound back; while muted, the bar shows <strong>🔇</strong>.
            Click elsewhere or press Esc to close it. The volume is remembered; the mute is not, so the app always opens with
            sound. It changes only the Bible reading. If 100% is too quiet, turn up Windows or the speakers.
          </li>
          <li>
            <strong>Play from a verse</strong>: right-click a verse and choose <strong>Play from verse 16</strong>. See{' '}
            <strong>Starting the audio on a verse</strong> below.
          </li>
          <li>
            <strong>The verse being read</strong> has an orange background as the audio plays, and the text scrolls to keep it in
            view. If you scroll away, the text stays where you put it; click the reference on the audio bar, such as{' '}
            <strong>John 3:16</strong>, to go back. Only you see this mark; to show the class where the audio is, tick <strong>Follow audio</strong>{' '}
            while presenting. Your own recordings need their verse
            times made first (see below). <strong>Track verse</strong> on the audio bar turns it
            off and on (orange means on), as does <strong>Track the verse being read</strong> in Settings.
          </li>
          <li>
            <strong>Playing only the selected verses</strong>: choose <strong>Selected verses</strong> above the text, then press
            ▶. Each passage is read in turn, with a short pause between them, and the bar shows which one it is, such as{' '}
            <strong>1 of 2</strong>. Right-click a verse to start there. This needs verse times, unless the passage is a whole
            chapter; a passage that cannot be played is skipped, and a message names it. <strong>Auto-continue</strong> does not
            apply. Choose <strong>Chapter</strong> to play whole chapters again.
          </li>
          <li>
            Opening another chapter stops the reading. With <strong>Auto-continue</strong> ticked, it goes on into the next
            chapter and the text moves with it.
          </li>
        </ul>

        <h3>Starting the audio on a verse</h3>
        <p>
          The audio can start at the beginning of any verse, never in the middle of one. It works at once for the LibriVox
          reading. Your own recordings, such as Scourby, need their verse times made first (see below).
        </p>
        <ol>
          <li>Open the chapter so it shows in the audio bar under the reading pane.</li>
          <li>
            Right-click a verse of that chapter and choose <strong>Play from verse 16</strong> (the menu names the verse you
            clicked). The reading starts just before that verse&apos;s first word.
          </li>
          <li>
            If the menu has no <strong>Play from verse</strong>, that chapter has no verse times yet: it plays from the start of
            the chapter as before.
          </li>
        </ol>

        <h4>When a verse starts in the wrong place</h4>
        <p>The verse times are found by the computer listening to the reading, and a few may be off. To correct one:</p>
        <ol>
          <li>Play the chapter.</li>
          <li>
            When you hear the verse begin, right-click it and choose <strong>Verse 16 starts here</strong>. The spot you were
            listening to is saved, less a moment for the time it takes to click.
          </li>
          <li>
            If it is close but clips the first word, or starts a little early, use <strong>Start ½ second earlier</strong> or{' '}
            <strong>Start ½ second later</strong>. The new start is saved and the audio plays from it, so you hear whether it is
            right. Repeat until it is.
          </li>
          <li>
            <strong>Use the automatic time</strong> takes your correction away. It is offered only for a verse you corrected.
          </li>
        </ol>
        <p>
          A verse must start after the verse before it and before the verse after it; a start that would not is not saved,
          and a note says why. Corrections are kept in this computer&apos;s settings and survive restarts and new versions.
        </p>

        <h4>Verse times for your own recordings</h4>
        <p className="help-caution">
          <strong>Caution — this takes a long time.</strong> Bible Display listens to every recording, one after another. A
          whole Bible takes several hours: about 5 hours on a fast desktop computer, and overnight on most laptops.
        </p>
        <ol>
          <li>
            Open the audio settings (the gear on the audio bar). Under <strong>My recordings</strong>, choose your folder of
            recordings if you have not already.
          </li>
          <li>
            Plug the computer in, and set Windows not to sleep while it is plugged in (Settings → System → Power → Screen and
            sleep). Bible Display also keeps Windows awake while it works.
          </li>
          <li>
            Click <strong>Find verse times…</strong>, read the note, and click <strong>Start</strong>. The first time, it
            downloads the speech tool (about 250 MB, once); this needs the internet.
          </li>
          <li>
            It shows which chapter it is on and, after a few chapters, about how long is left. You can keep using Bible
            Display; each chapter offers <strong>Play from verse</strong> as soon as it is done.
          </li>
          <li>
            Before you teach, click <strong>Pause</strong> (it makes the computer work hard), and <strong>Resume</strong>{' '}
            afterwards. <strong>Stop</strong>, or closing Bible Display, ends the run without losing what is done; next time
            the audio settings offer <strong>Carry on finding verse times</strong>.
          </li>
          <li>
            When it finishes, it says how many chapters have verse times, and lists any recording it could not read (those
            play from the start of the chapter).
          </li>
          <li>
            The verse times are saved in <code>Bible Display verse times.json</code> in your recordings folder; nothing else
            there is changed. If the folder can&apos;t be written to (a read-only drive, say), they are kept in Bible
            Display&apos;s settings on this computer instead, and it says so.
          </li>
          <li>
            When you copy the recordings to another computer, such as the church laptop, copy the whole folder,{' '}
            <code>Bible Display verse times.json</code> included; the verse times then work there too, with no waiting.
          </li>
          <li>
            <strong>Sharing with other teachers:</strong> the verse times work with any copy of the same recordings, however
            it was copied, downloaded or bought, because each recording is recognized by its contents, not its date. Give
            them <code>Bible Display verse times.json</code> to put in their recordings folder. A different reading of the
            Bible is not recognized; those chapters simply play from their start. Your corrections stay on your own computer
            and are not in the file.
          </li>
          <li>
            If you replace a recording with a different file, that chapter plays from its start again until you find verse
            times again (only the replaced recordings are done).
          </li>
          <li>
            For developers: <code>npm run own-verse-times -- &quot;your recordings folder&quot;</code> makes the same file
            with a larger speech model. It is a little more accurate and about three times slower.
          </li>
        </ol>

        {watch('verseaudio')}

        <h3>Saving and printing</h3>
        {watch('saving')}
        <p>
          These work on the selected verses. Right-click the reading pane to <strong>Save verse list…</strong> (a <code>.txt</code> you can bring
          back with Open… in the Lesson tab) or <strong>Save verse text…</strong> (headings and full verse text to paste
          elsewhere).
        </p>
        <p>
          Right-click → <strong>Print…</strong> to print the passages (Jesus' words in red), or choose
          "Microsoft Print to PDF" for a PDF.
        </p>
        <p>
          Right-click → <strong>Add to Recent</strong> to save the selected verses to the Recent list.
          Right-click → <strong>Clear</strong> to deselect every verse (the same as
          the Clear button or Esc).
        </p>

        <h3>Exporting the Bible</h3>
        {watch('export')}
        <p>
          Click <strong>Export…</strong> at the top to save the whole Bible, any books you tick, or passages you type
          (<code>ps 23, jn 3:16-18</code>) as a PDF or plain text. PDFs come in <strong>Standard</strong> or{' '}
          <strong>Large print</strong>, with Jesus' words in red, and can include Strong's numbers after the words.
          Nothing on the display changes while you export.
        </p>

        <h3>Settings</h3>
        {watch('settings')}
        <p>
          <strong>Settings</strong> (top row) chooses what a click does, what an empty display shows, and more. Every change is saved at once.
        </p>
        <ul>
          <li>
            <strong>A cross-reference</strong> (and a verse in a word study) and <strong>a search result</strong>: <strong>Show it instead</strong> (the
            selection becomes what you clicked) or <strong>Add it to the selection</strong>.
          </li>
          <li>
            <strong>A verse in Browse</strong>: <strong>Select only that verse</strong> or{' '}
            <strong>Add it to the selection</strong>. With Add, Shift+click adds the range too; Ctrl+click works as before.
          </li>
          <li>
            In Add mode, a plain click on something already selected never removes it; use ✕ beside a passage in the list above the
            text, or Ctrl+click a verse.
          </li>
          <li>
            <strong>When there are no verses to show</strong>: the display shows <strong>the logo and “Bible Display”</strong>, or{' '}
            <strong>a blank screen</strong> in the display&apos;s background color. <strong>Blank</strong> (B) shows the same.
          </li>
          <li>
            <strong>Lesson, Recent, Plan and Memory show</strong>: <strong>all their buttons</strong>, or <strong>one button with a
            drop-down menu</strong>. With the menu, click ▾ beside the button for everything else Help names in those tabs.
          </li>
          <li>
            <strong>Go on to the next chapter when one ends</strong> is the same choice as in Audio settings.
          </li>
          <li>
            <strong>Track the verse being read</strong> is ticked at first. Untick it and the text no longer shows, or follows,
            where the audio is. <strong>Track verse</strong> on the audio bar is the same choice.
          </li>
          <li>
            <strong>Page Down / Page Up step through a lesson while presenting</strong> is ticked at first; untick it to keep those
            keys for scrolling.
          </li>
          <li>
            <strong>Show captions on the Help videos</strong> is ticked at first. Untick it and the videos start without captions;
            you can still turn them on for one video from the player&apos;s ⋮ menu.
          </li>
          <li>
            <strong>Online resources</strong>: the links in the Commentary section. <strong>Add link</strong> asks for a name and
            a web address. Tick <strong>Follows the passage</strong> and put codes in the address for the chapter you are reading:{' '}
            <code>{'{book}'}</code> (john), <code>{'{Book}'}</code> (John), <code>{'{osis}'}</code> (John),{' '}
            <code>{'{chapter}'}</code> (3), <code>{'{chapter:3}'}</code> (003), <code>{'{enduringword}'}</code> (john-3) or{' '}
            <code>{'{c2000}'}</code> (Jhn/Jhn_003). <strong>Try it</strong> opens a link for John 3.
          </li>
        </ul>

        <h3>Text style</h3>
        {watch('style')}
        <p>
          <strong>Text style</strong> has two tabs. <strong>Reading</strong> sets the font, size and layout of the reading pane.{' '}
          <strong>Display</strong> sets the fonts, sizes and colors of the display, and <strong>Display on</strong> chooses
          which monitor it uses.
        </p>

        <h3>Teacher view</h3>
        {watch('teacher')}
        <p>
          While presenting, click <strong>Teacher view</strong> or press <kbd>T</kbd>. It fills this window with what you need while
          you teach; the class never sees it. Maximize the window to fill your screen.
        </p>
        <ul>
          <li>
            <strong>The class sees</strong> is a picture of the display. <strong>My note</strong> is the lesson step&apos;s private
            note, in large letters; A− and A+ beside it change its size. <strong>Next</strong> is the lesson&apos;s next step, or the
            next point of a slide. Points the class has not seen yet are gray under your note.
          </li>
          <li>
            <kbd>N</kbd>, <kbd>P</kbd>, <kbd>B</kbd> and a presentation clicker work as always. Here <kbd>↑</kbd> and <kbd>↓</kbd>{' '}
            scroll the display.
          </li>
          <li>
            <strong>Right-click a verse</strong> the class sees to play the audio from it, copy it, or add it to your memory verses.
            <strong> Add note</strong>, <strong>Look up</strong> and <strong>Show in harmony</strong> go back to the study window
            and open there. With <strong>Follow</strong> on, the class sees the harmony too.
          </li>
          <li>
            <strong>Drag over words</strong> the class sees to give them a color or make them bold or underlined. The class sees it at
            once. <kbd>Esc</kbd> lets go of the words.
          </li>
          <li>
            <strong>Click a word</strong> to read its Strong&apos;s entry in place of your note; <strong>Show my note</strong>, or the
            next step, brings the note back. The class sees the entry only if <strong>Show on display</strong> is ticked in the
            Strong&apos;s section and <strong>Follow</strong> is on.
          </li>
          <li>
            The audio bar is at the bottom. Playing changes nothing for the class unless <strong>Follow audio</strong> is ticked.
          </li>
          <li>
            Click <strong>Set when class ends</strong> beside the clock to see the minutes left. They stand out for the last 5
            minutes, and never make a sound. The time is kept for next week.
          </li>
          <li>
            <kbd>Esc</kbd> goes back to the study window and clears nothing. <kbd>/</kbd> goes back with the cursor in the verse box,
            ready for a reference. The display stays as it is.
          </li>
        </ul>

        <h3>Presenting on a second monitor</h3>
        {watch('presenting')}
        <p>
          Click <strong>Present</strong> to open the display and show the selected verses on it. With one monitor, it opens in a
          window. After that your reading and searching are private: the display changes only when you click{' '}
          <strong>Send to display</strong> or press <kbd>Ctrl</kbd>+<kbd>Enter</kbd>.
        </p>
        <p>
          With more than one monitor connected, the list beside Present chooses which one the display uses. You can change it
          while presenting, and it is remembered. The display fills the monitor, except on the one this window is on (marked
          “this screen”), where it opens in a window you can move and resize. Its size and place are remembered.
        </p>
        <p>
          While there are no verses on the display, or it is blanked, it shows the Bible Display logo. To have a blank screen
          instead, open <strong>Settings</strong> and choose <strong>Show a blank screen</strong>.
        </p>
        <ul>
          <li>
            <strong>Follow</strong> starts ticked: every change to the selected verses goes to the display at once. Untick it to
            keep your reading private until you Send. Your choice is remembered.
          </li>
          <li>
            <strong>Follow audio</strong>: tick it and, while the audio plays, the display shows the chapter being read (or your
            selected verses, when only those are played), dims all but the verse being read, and scrolls along. A passage already on the display stays until the reading goes past it.
            If you send something else, or scroll the display away, it stays where you put it; press ▶ again, or scroll back, to
            go on following. Your own recordings need their verse times made first; without them the chapter shows with no
            verse marked.
          </li>
          <li>
            <strong>Blank</strong> hides the verses for a moment and shows the logo (or a blank screen); click it or press B again to bring them back.
          </li>
          <li>
            ▲ and ▼ scroll the display, and A− and A+ change its text size. The small picture under Display in the Study column
            shows what is on it; the mouse wheel over the picture scrolls the display too.
          </li>
          <li>
            <strong>Stop</strong> closes the display, so that monitor shows the Windows desktop. For a short pause, use{' '}
            <strong>Blank</strong> instead.
          </li>
        </ul>
        <p>
          With Follow off, Clear and Esc leave the display alone. To go back to the logo or blank screen, clear the selected verses and then send.
        </p>
        <h3>Teaching on Zoom or Google Meet</h3>
        <p>
          Share only what the class should see. Your notes, your searching and the teacher view then stay private.
        </p>
        <ul>
          <li>
            <strong>With two screens</strong>: choose the second one in the list beside Present and click <strong>Present</strong>.
            Then share that whole screen: in Zoom, click Share; in Meet, share your screen and choose{' '}
            <strong>Your entire screen</strong>.
          </li>
          <li>
            <strong>With one screen</strong>: click <strong>Present</strong>. The display opens in a window. In
            Zoom, click Share; in Meet, share your screen and choose <strong>A window</strong>. Pick the window named <strong>Bible Display - Class screen</strong>, not the one named Bible Display. You can then
            work in front of it, and the class goes on seeing it.
          </li>
          <li>
            Don&apos;t minimize the class window: it can&apos;t be shown then. Stop closes it, so share it again after the next Present.
          </li>
          <li>
            For the class to hear the Bible audio, tick <strong>Share sound</strong> in Zoom&apos;s share window. In Meet, turn on{' '}
            <strong>Also share system audio</strong> where you choose what to share; that needs Windows 11 and an up-to-date Chrome.
          </li>
          <li>
            To show how you use Bible Display itself, share your whole screen instead. The class then sees everything on it, your
            notes too.
          </li>
        </ul>
      </div>
      {playing && <VideoPlayer video={playing} captions={captions} onClose={() => setPlaying(null)} />}
    </div>
  )
}
