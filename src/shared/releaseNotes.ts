export interface ReleaseNote {
  version: string
  /** The day it was built, YYYY-MM-DD. */
  date: string
  changes: string[]
}

/** What changed in each version, newest first, in the words a user would use. Add the next version's before `npm run dist`. */
export const RELEASE_NOTES: ReleaseNote[] = [
  {
    version: '0.1.57',
    date: '2026-12-31',
    changes: [
      'Change your reading plan without losing your ticks: in Plan, click Edit plan… to choose another free day, or the day to go on from. The readings you have not done yet get new dates.',
      'Lesson, Recent, Plan and Memory can show one button with a drop-down menu in place of all their buttons. Choose it in Settings, under My Work buttons.',
      'Recent has buttons for Save list… and Open list….',
    ],
  },
  {
    version: '0.1.56',
    date: '2026-12-31',
    changes: [
      'Save your Recent list and open it again later: right-click anywhere in Recent (in My Work) for Save list…, Open list… and Clear list. A saved list is a plain text file with one line per entry. Opening one takes the place of what is in Recent, and asks first.',
    ],
  },
  {
    version: '0.1.55',
    date: '2026-12-31',
    changes: [
      'Teaching on Zoom or Google Meet with one screen: the window the class sees goes on showing new verses when another window covers it. Before, it could stop at an old verse.',
      'That window is now named Bible Display - Class screen, so it is easy to pick when you share it. Help has a new section, Teaching on Zoom or Google Meet.',
    ],
  },
  {
    version: '0.1.54',
    date: '2026-12-31',
    changes: [
      'Shift+Esc goes back to the verse box from the Topics and Dictionary boxes too, and while you are writing a note or changing a lesson\'s title or notes. What you typed there is kept.',
    ],
  },
  {
    version: '0.1.53',
    date: '2026-12-31',
    changes: [
      'Click a reading in your reading plan to hear it: the audio plays it and the rest of that day\'s readings, and the reading window goes along. To open a reading without the audio, right-click it and choose Open without playing.',
    ],
  },
  {
    version: '0.1.52',
    date: '2026-12-31',
    changes: [
      'Help has an index: click a subject to go to it. The index stays at the top as you scroll; click Index to fold it away or bring it back. The list of videos folds too.',
    ],
  },
  {
    version: '0.1.51',
    date: '2026-12-31',
    changes: [
      'The Help videos on the yearly reading plan and the teacher view are filmed again. They now show Begin at, and how to play, mark and look up the verses the class sees.',
    ],
  },
  {
    version: '0.1.50',
    date: '2026-12-31',
    changes: [
      'The teacher view has the audio bar, and you can work with the verses the class sees: right-click one to play from it, copy it, add a note and more; drag over words to color, bold or underline them; click a word for its Strong\'s entry.',
      'A reading plan can begin where you already are: choose Genesis to Revelation and type a chapter or verse, such as ex 12:14, in Begin at. It goes on from there to the end of Revelation.',
    ],
  },
  {
    version: '0.1.49',
    date: '2026-12-30',
    changes: [
      'Press Shift+Esc to go back to the verse box and add more verses. Nothing in it is cleared, and what the class sees stays as it is.',
      'In a lesson saved as a PDF, the name of a map or slide is always on the same page as its picture.',
    ],
  },
  {
    version: '0.1.48',
    date: '2026-12-30',
    changes: [
      'When you give words a color, the letters now change color in the reading area too, as they do on the display. A color that would be hard to read there is shown in a darker or lighter shade.',
      'Put Browse, Search and My Work in your own order, as you can the sections of the Study column: drag one by its name, or right-click the name. The order is remembered.',
      'Dragging again over words that are still selected brings the colors up again.',
      'Help has two new videos, Finding verses by subject and Your own slides in a lesson. The others are filmed again with the new features.',
    ],
  },
  {
    version: '0.1.47',
    date: '2026-12-30',
    changes: [
      'Make words in a verse bold or underlined, with or without a color: drag over them and click B or U in the colors that pop up, or press Ctrl+B or Ctrl+U. The class sees it too.',
      'Remove highlight is now Remove all: it takes the color, bold and underline off the words.',
    ],
  },
  {
    version: '0.1.46',
    date: '2026-12-30',
    changes: [
      'Save Help as a PDF, to read in its own window or print: open Help and click Save as PDF… at the top. It has a contents list you can click.',
    ],
  },
  {
    version: '0.1.45',
    date: '2026-12-29',
    changes: [
      'Add a PowerPoint file to a lesson directly: choose Add slides from a file… and pick it. Each slide becomes a step. PowerPoint must be on the computer where you add it.',
      'Your PowerPoint notes come too, as the private note of each step, and hidden slides are left out. Sound, video and animations do not play.',
    ],
  },
  {
    version: '0.1.44',
    date: '2026-12-29',
    changes: [
      'Put your own slides in a lesson, between the verses and maps: New slide… in the Lesson tab makes one with a heading, points, a picture, or all three.',
      'Tick Show one point at a time and each press of N, Next or your clicker shows the class one more point.',
      'Bring in slides you already have from another program: save them there as a PDF or as pictures, then choose Add slides from a file….',
      'A lesson with pictures is saved as one .lesson file with the pictures inside. Other teachers need this version to open a lesson with slides.',
      'Slides are printed by Export…, and by Handout… if you tick Include slides.',
    ],
  },
  {
    version: '0.1.43',
    date: '2026-12-29',
    changes: [
      "Find verses by subject: the new Topics section in Study has Nave's Topical Bible and Torrey's New Topical Textbook. Type a subject, such as forgiveness.",
      'Click a verse to see the subjects it is listed under in both books, and click one to open it there.',
      'Open a point to read its verses, or click + to add them all to the selection.',
    ],
  },
  {
    version: '0.1.42',
    date: '2026-12-28',
    changes: [
      "Make the words of any one section larger or smaller, such as Strong's, Maps or Notes: hold Ctrl and turn the mouse wheel over it, or pinch on a touchpad. Each section keeps its own size.",
      'Or right-click the name of a section and choose Larger text, Smaller text or Usual size.',
      'Ctrl and the mouse wheel also change the size of the reading text.',
    ],
  },
  {
    version: '0.1.41',
    date: '2026-12-26',
    changes: [
      'Nine new videos in Help: following the audio; word study, dictionary and commentary; notes on verses; comparing translations; the harmony of the Gospels; the yearly reading plan; memory verses; student handouts; and the teacher view.',
      'The other videos are filmed again, so they show Bible Display as it is now.',
      'Each of the new features has a Watch how link beside it in Help.',
      'While verse times are being found for your own recordings, the progress bar in Audio settings stays in view.',
    ],
  },
  {
    version: '0.1.40',
    date: '2026-12-26',
    changes: [
      'Compare translations: click Compare above the text to read the American Standard Version, the World English Bible or the Berean Standard Bible beside the King James Version, verse by verse.',
      'Show other translations, at the top of the Compare menu, hides them all in one click and brings the same ones back.',
      'The class can see the same columns on the display, or you can compare on your own.',
      'Verses not in a translation, in the Compare menu, lists every verse of the King James Version that the others leave out. Click one to open it, or copy the list.',
    ],
  },
  {
    version: '0.1.39',
    date: '2026-12-26',
    changes: [
      'Teacher view: while presenting, see what the class sees, your note in large letters, the next step of the lesson and the time on one screen. Click Teacher view or press T.',
      'Set when class ends, and the teacher view shows the minutes left.',
      'In the teacher view, Esc goes back to the study window, and / goes straight to the verse box.',
      'Roll up all, at the top of Find and Study, folds every section to its name. Open again brings back the ones you had open.',
      'The Lists section is now called My Work. It still holds your lesson, Recent, reading plan and memory verses.',
    ],
  },
  {
    version: '0.1.38',
    date: '2026-12-26',
    changes: [
      'Harmony of the Gospels: the new Harmony section lists the life of Christ in order. Open an event to compare what Matthew, Mark, Luke and John each tell, side by side.',
      'Show the accounts side by side on the display, and choose which Gospels the class sees.',
      'Right-click a verse in the Gospels and choose Show in harmony to open its event.',
    ],
  },
  {
    version: '0.1.37',
    date: '2026-12-26',
    changes: [
      'Memory verses: the new Memory tab in Lists keeps the verses you want to learn by heart. Practice hides a few more words each time, and verses you know come back less and less often.',
      'Practice with the class: the display shows the passage with blanks while you see every word.',
      'Print your memory verses as cards to cut out, as Word or PDF.',
    ],
  },
  {
    version: '0.1.36',
    date: '2026-12-26',
    changes: [
      'Yearly reading plan: the new Plan tab in Lists takes you through the whole Bible in a year. Choose the Old and New Testament together or straight through, the day to start, and a free day each week if you want one.',
      'Click a reading to open it and tick it off. If you fall behind, one click moves the unread days on.',
      'Print the plan for the class as Word or PDF, with dates or day numbers and your own title.',
    ],
  },
  {
    version: '0.1.35',
    date: '2026-12-26',
    changes: [
      'Student handouts: from a lesson, make a page to print with blanks to fill in, your own questions and a word list. Click the words to leave out, or let the app suggest some.',
      'The answer sheet is saved as a separate file. Both can be Word or PDF, and the blanks and questions are kept with the lesson.',
    ],
  },
  {
    version: '0.1.34',
    date: '2026-12-26',
    changes: [
      "Bible dictionary: click a word, or right-click it and choose Look up, to read about it in Easton's or Smith's Bible Dictionary, with what a name means.",
      'You can also type a name in the Dictionary section. It works without the internet.',
      'Put the sections of the Study column in your own order: drag one by its name, or right-click the name. The order is remembered.',
    ],
  },
  {
    version: '0.1.33',
    date: '2026-12-26',
    changes: [
      'Notes on verses: write your own private notes on a verse or a passage. A ✎ marks verses that have one, and references in a note are links.',
      'All your notes can be listed, searched, saved to a file and brought back. The app also keeps a copy for each of the last 10 days you used it.',
    ],
  },
  {
    version: '0.1.32',
    date: '2026-12-26',
    changes: [
      "Word study: with each Strong's entry, see every verse that uses the Hebrew or Greek word, and how the KJV translates it.",
      'Verses you select in Browse are added to the Recent list, which now keeps 50 entries instead of 20.',
    ],
  },
  {
    version: '0.1.31',
    date: '2026-12-26',
    changes: [
      'Play only the verses you selected: choose Selected verses and press Play. Each passage is read in turn, with a short pause between them.',
    ],
  },
  {
    version: '0.1.30',
    date: '2026-12-26',
    changes: [
      'Follow audio: tick it while presenting, and the display shows the chapter being read, with the verse being read standing out, and scrolls along.',
    ],
  },
  {
    version: '0.1.29',
    date: '2026-12-26',
    changes: ['The Track verse button on the audio bar turns tracking the verse being read on and off.'],
  },
  {
    version: '0.1.28',
    date: '2026-12-26',
    changes: [
      'The verse being read is marked in the reading pane as the audio plays, and the text scrolls to keep it in view. Settings can turn this off.',
      'The audio bar names the verse being read. Click it to go back to that verse.',
    ],
  },
  {
    version: '0.1.27',
    date: '2026-12-26',
    changes: ['Volume: click the speaker on the audio bar for a volume slider and a mute button. The volume is remembered.'],
  },
  {
    version: '0.1.26',
    date: '2026-12-25',
    changes: [
      'Settings can show a blank screen instead of the logo when there are no verses on the display. The Blank button shows the same.',
      'Start ½ second earlier and Start ½ second later now play from the new start, so you can hear whether it is right.',
    ],
  },
  {
    version: '0.1.25',
    date: '2026-12-23',
    changes: ['Release notes: Help now lists what changed in each version.'],
  },
  {
    version: '0.1.24',
    date: '2026-12-23',
    changes: [
      'Copy and paste with Ctrl+C, Ctrl+X and Ctrl+V, or the right-click menu.',
      'Copy selected verses, or the whole chapter, with the reference and verse numbers.',
      "Copy words, or a whole section, from Strong's, Cross-references and Commentary.",
      'Cut, Copy and Paste on the right-click menu of the boxes you type in.',
    ],
  },
  {
    version: '0.1.23',
    date: '2026-12-21',
    changes: ['While presenting, press Esc twice to go into the verse box. Pressing it once keeps N, P and B working.'],
  },
  {
    version: '0.1.22',
    date: '2026-12-21',
    changes: ['Settings can turn off the captions on the Help videos.'],
  },
  {
    version: '0.1.21',
    date: '2026-12-21',
    changes: [
      'Start the audio at any verse: right-click the verse and choose Play from verse.',
      'Correct a verse that starts in the wrong place, from the same menu.',
      'Find verse times for your own recordings, such as Scourby, in the audio settings.',
      'A new Help video about verse times for your own recordings.',
    ],
  },
  {
    version: '0.1.19',
    date: '2026-12-20',
    changes: ['The church name now reads Landmark Missionary Baptist Church of Banning CA.'],
  },
  {
    version: '0.1.18',
    date: '2026-12-19',
    changes: [
      'Lessons: build a list of passages and maps with private notes, and step through it while you teach.',
      'Export a lesson as a Word document or a PDF.',
      "Commentary on the verse you click, from Jamieson-Fausset-Brown and Matthew Henry's Concise.",
      'Buttons for online resources, which you can change in Settings.',
      'Open any section in its own window.',
      'Drag the edges of the Find and Study columns to resize them.',
      'Instruction videos in Help.',
    ],
  },
  {
    version: '0.1.17',
    date: '2026-12-16',
    changes: [
      'Listen to the chapter you are reading, with the LibriVox reading or your own recordings.',
      'Cross-references for the verse you click.',
      'A Settings window, where you choose whether a click shows a verse or adds it to the selection.',
      'Shift+click in Browse can add a range of verses.',
    ],
  },
  {
    version: '0.1.16',
    date: '2026-12-15',
    changes: [
      'Bible maps, with suggestions for the chapter you are reading. Zoom in, drag, and show them on the display.',
      'Follow starts ticked, and your choice is remembered.',
    ],
  },
  {
    version: '0.1.15',
    date: '2026-12-14',
    changes: ['Blank shows the logo instead of an empty display.'],
  },
  {
    version: '0.1.14',
    date: '2026-12-14',
    changes: ['Help teaches regex searches step by step, with examples to copy.'],
  },
  {
    version: '0.1.13',
    date: '2026-12-14',
    changes: [
      'A new study window, with a reading pane in the middle and columns that fold away on each side.',
      'Read chapter by chapter without changing the verses you selected.',
      'Present: the display opens only when you ask, on the monitor you choose.',
      'Light and Dark looks, and separate text styles for reading and for the display.',
      'Export the whole Bible, books or passages as a PDF or plain text.',
      'The logo shows on the display while it has no verses.',
      'Corrected typing errors in Matthew 5:30, Isaiah 47:11, Ezra 8:15 and 1 Chronicles 1:11.',
    ],
  },
  {
    version: '0.1.12',
    date: '2026-10-22',
    changes: ['A scrollbar beside the live preview scrolls the display.'],
  },
  {
    version: '0.1.11',
    date: '2026-10-22',
    changes: [
      'Search the Bible for words, phrases or patterns.',
      'Browse: pick books, chapters and verses from lists.',
      "Click a word to see its Strong's entry, and show the entry on the display.",
      'List verses with periods, such as ps 23.1.3.4.',
      'Clear and Add to Recent on the right-click menu, and a button to clear the Recent list.',
      'Fold away the settings panel to make the preview wider.',
      'Esc puts the cursor back in the verse box.',
    ],
  },
  {
    version: '0.1.8',
    date: '2026-09-27',
    changes: ['Help explains how to show the rest of a chapter with two periods (..).'],
  },
  {
    version: '0.1.7',
    date: '2026-09-27',
    changes: [
      'Type two periods (..) after a verse to show the rest of its chapter.',
      'Each reference heading stays at the top while you scroll.',
    ],
  },
  {
    version: '0.1.6',
    date: '2026-09-27',
    changes: ['Added the copyright notice and license: free to use and share, but not to sell.'],
  },
  { version: '0.1.5', date: '2026-09-27', changes: ['Print the verses on the screen.'] },
  { version: '0.1.4', date: '2026-09-27', changes: ['Save the verses on the screen as a list or as text.'] },
  { version: '0.1.3', date: '2026-09-27', changes: ['Black as a highlight color.'] },
  { version: '0.1.2', date: '2026-09-27', changes: ['White as a highlight color.'] },
  {
    version: '0.1.1',
    date: '2026-09-27',
    changes: ['Highlight colors pop up beside the words you select.', 'Help shows the version number.'],
  },
  {
    version: '0.1.0',
    date: '2026-09-26',
    changes: [
      'The first version: type references and show King James verses on a second screen, with the words of Jesus in red.',
      'Choose the fonts, sizes, colors and monitor for the display.',
      'Highlight words, open a list of verses from a file, and go back to recent ones.',
    ],
  },
]

/** The version `npm version patch` makes from this one. */
export function nextPatch(version: string): string {
  const [major, minor, patch] = version.split('.').map(Number)
  return `${major}.${minor}.${patch + 1}`
}

/** What is wrong with the notes for building `version`; empty when they are ready. */
export function checkReleaseNotes(version: string, notes: ReleaseNote[] = RELEASE_NOTES): string[] {
  const note = notes[0]
  if (note?.version !== version) return [`No release notes for ${version}: add them at the top of src/shared/releaseNotes.ts.`]
  return note.changes.some(c => c.trim() !== '') ? [] : [`The release notes for ${version} are empty.`]
}

/** "December 23, 2026". The date is a plain day, so no time zone may move it. */
export const releaseDate = (date: string): string =>
  new Date(`${date}T00:00:00Z`).toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric', timeZone: 'UTC' })
