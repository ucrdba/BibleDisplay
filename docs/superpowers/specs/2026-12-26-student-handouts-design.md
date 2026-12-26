# Student handouts — design

Date: 2026-12-26. Status: design approved in chat; this spec awaits the user's review.

## Goal

From a lesson that is already built, a teacher makes a page to print for the class: the verses with blanks to fill in, their
own questions with lines to write on, and a separate answer sheet for themselves.

Decided with the user: the teacher clicks the words to blank and the app can suggest some; questions go under the passage
they are about, with room for more at the end; a word list can be turned on or off.

## Out of scope

Multiple choice and matching; first letters as hints; a handout without a lesson; blanks in questions; showing a handout on
the display; choosing fonts (the Word file can be edited). **Export…** stays as it is and leaves the handout parts out.

## The Handout window

- **Handout…** in the Lesson tab, after **Export…**, greyed out while the lesson has no steps. It opens over the study window,
  nearly filling it, also when Lists is in its own window. **Close** or Esc closes it; while it is open the study window's
  own keys do nothing.
- It shows the handout as a page: title, name and date lines, word list, then each step in order. A passage has its
  reference, its verses with their numbers, and its questions. A map has its picture and name. A step that cannot be shown
  has its text and "(not found)".

### Blanks

- A click on a word blanks it; another click brings it back. A blanked word is underlined on a tinted background and still
  readable. With the keyboard, the arrow keys move from word to word and Space does the same.
- A word is what stands between spaces without its punctuation: "world," leaves its comma, and "God's" and "Beth-el" are one
  word. A verse shown twice in one step has the same blanks in both places.
- **Suggest blanks** with **Few | Some | Many** (about one word in 14, 9 or 6; Some at first). It works on all passages:
  - It never takes a blank away. Blanks already there count, so asking again for the same amount adds none, and says so:
    "There are already that many blanks."
  - It skips little words ("the", "unto", "shall", "hath"…) and words of fewer than four letters, except names. It prefers names
    and longer words, spreads them over the verses, and never puts two next to each other.
  - The same lesson gives the same suggestions.
- Each passage has **Clear blanks**, and a tick **Leave whole**: it prints without blanks, Suggest skips it, and its blanks
  come back when the tick is taken off.

### Questions

- **Add question** under each passage and map, and under **About the whole lesson** at the end.
- A question has its text, **Lines** (0 to 10, 2 at first), and **Answer (only on your answer sheet)**. Text and answer are one
  paragraph each; Enter adds the next question. Questions can be moved up and down in their place, and deleted.
- They are numbered through the whole handout. One without text is not printed, and is dropped when the window closes.

### Choices

- **Word list**, **Name and date lines** and **Maps**: tick boxes, all on at first, kept with the lesson.
- **Undo** takes back the last change made in this window (up to 20).

## What is saved as a file

- **Word (.docx)** or **PDF**, and **Open it when saved**, as in Export; both are remembered for the session.
- **Save handout…** writes the students' page, named `<title> - handout`. **Save answer sheet…** writes the other, named
  `<title> - answers`; it is greyed out when there are no blanks and no answers. Each asks for its place and shows
  "Saved: …" or why it could not be saved. Steps that cannot be shown give the same warning first as in Export.
- **Students' page:**
  - The title, then `Name ________ Date ________`.
  - **Words to use:** each blanked word once, ignoring capitals, in mixed-up order. The order stays the same each time for
    the same words, and is never the order in the text when there are three or more. If a word is needed more than
    once, the heading is "Words to use (some more than once)".
  - The steps. Every blank has the same length whatever the word. Verses with blanks have wider lines, for handwriting.
  - Each question with its writing lines across the page. A question stays on one page with its first line, and a passage's
    heading with its first verse.
- **Answer sheet:** the same page with "Answer sheet" under the title, no name and date lines or word list, each blanked word
  filled in, bold and underlined, and each answer under its question instead of the lines.
- **Private:** neither has the opening note, step notes or notes on verses. The students' file has no answer and no sign of
  which word belongs to which blank anywhere in it, also not in its properties or hidden text. The main process builds the
  students' page from a copy with the answers taken out.

## Keeping it with the lesson

- Blanks, questions and choices are part of the lesson: a change marks it unsaved, Save writes it in the lesson's file, and
  the lesson the app keeps between sessions has it too. Moving a step takes its handout part along; deleting it deletes it.
- In the file they are lines starting with `#handout`, after the step they belong to, or before the first step for the whole
  lesson. Older versions take lines with `#` for comments, so they open such a lesson as before; saving it there drops them.

```text
Lesson: Born again
#handout options words=on name=on maps=off
#handout question 3 How will you use this lesson?
John 3:16
> my private note
#handout blank 43.3.16 4 loved
#handout question 2 Who can have everlasting life?
#handout answer Whoever believes in him.
```

- A blank is the verse, the word's place in it and the word itself. One whose word is not there, or whose verse is not in the
  step any more, is left out. `#handout whole` is Leave whole. A `#handout` line that cannot be read is ignored.
- A lesson without a handout is written exactly as today.
- Limits: 50 questions for each step and for the whole lesson, 500 characters a question, 1,000 an answer.

## How it is built

- `src/shared/handout.ts`: the types, words of a verse, blanks, suggestions, word list, and the edits; pure code.
- `src/shared/lesson.ts`: `Lesson.handout?` and `LessonStep.handout?`, read, written and checked with the rest.
- `src/main/lessonExport/handoutDoc.ts` turns a lesson into blocks, as `lessonDoc.ts` does; the Word and PDF writers learn
  blanks, filled-in words, writing lines and the word list. Saving, opening and map pictures are shared with Export through
  one new call, `exportHandout({ lesson, sheet: 'students' | 'answers', format, open })`.
- `HandoutWindow.tsx` and `useHandout.ts` in the study window. Verses come from the Bible database, as in the reading pane.

## Errors

- The verses cannot be loaded: "Couldn't load the verses." with **Retry**; the lesson is not changed.
- The file cannot be written (for example, open in Word): the reason is shown and no partial file is left.

## Testing

- **Words and blanks:** punctuation, possessives, hyphens, a word twice in a verse, a verse twice in a step, faulty blanks.
- **Suggestions:** the amounts, never two together, never a little word, names kept, existing blanks untouched, Leave whole.
- **Word list:** once each, mixed up, the same each time, the "more than once" heading.
- **Lesson file:** there and back unchanged; a lesson without a handout is byte for byte as before; the parser of 0.1.34 opens
  the new file with the same steps and notes; bad lines and limits.
- **Files:** real Word and PDF files are opened and read. The students' file has no answer or note in any part of it. A blanked
  word that is nowhere else in the lesson is only in the word list, and with the list off it is not in the file at all.
  Every blank has the same length.
- **Window:** clicks, keyboard, Suggest, Clear, Leave whole, questions, Undo, choices, and that Esc and typing never
  reach the study window or the display.
- **The real app:** build a lesson, make a handout, save both files, save the lesson, restart, and find it all there. Pictures of
  both pages are looked at.
- Help, README, and the next version's release notes.
