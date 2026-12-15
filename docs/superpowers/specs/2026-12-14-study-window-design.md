# Study Window — Design Spec

**Date:** 2026-12-14
**Status:** Approved

## 1. Purpose

Make Bible Display a comfortable single-window study app, in the manner of e-Sword, that works well
on one monitor. Verses are found exactly as they are today. Showing verses on a second monitor
becomes something the user turns on with **Present**, so reading and searching can be private.

## 2. Scope

**In scope**
- One study window: Find on the left, a large reading pane in the middle, Study on the right.
- Side columns that fold, and sections inside them that fold separately.
- Reading whole chapters or only the selected verses.
- Present, Send to display, Follow and Stop.
- Light and Dark looks for the study window.
- Separate text settings for reading and for the display.

**Out of scope**
- Notes, cross-references and commentaries. Each gets its own design later, as a section in the Study
  column. This version shows no placeholders for them.
- Other Bible translations, more than one reading pane, and resizing columns by dragging.
- Changes to search, the reference parser, the Export window, or the look of the display.

## 3. Behavior

### 3.1 Two separate things

- **Reading**: the one chapter open in the reading pane.
- **Selection**: the passages the user has chosen, in order.

Moving between chapters never changes the selection. Setting the selection from the verse box, search
or lists opens the chapter of its first passage. Selecting in Browse or by verse number, and removing
or clearing passages, leaves the open chapter where it is. A third thing, what is **on the display**, changes
only as described in 3.5.

### 3.2 Layout

- **Toolbar**: verse box, **Show**, **Text style**, the Light/Dark switch, **Export…**, **? Help**,
  **Present**.
- **Find** (left) has three sections: **Browse**, **Search** and **Lists**. Lists holds today's
  Imported and Recent lists as two tabs.
- **Reading pane** (middle) takes all remaining width and cannot be folded. Its lines of text are
  kept to a readable length.
- **Study** (right) has **Strong's**, and above it **Display** while presenting.
- « and » fold a column to a thin strip. Clicking a section's name opens or closes it; any number can
  be open. Open sections share the column's height, each with its own scrolling, and the column
  itself scrolls when they do not fit.
- The first time, both columns are open, with Browse, Search and Strong's open and Lists closed.
- **Ctrl+F**, or `?words` or `/pattern/` in the verse box, opens the Find column and the Search
  section if needed, then puts the cursor in the search box. Looking up a word opens the Study column
  and the Strong's section.

### 3.3 Finding verses

- The verse box accepts everything it does now, with the same suggestions, hints and errors.
- Search keeps its four modes, its limits (whole Bible, testament, Gospels, one book), quoted phrases,
  wildcards, and Ctrl/Shift selection of results.
- The verse box, search results and lists set the selection by the same rules as today, including
  which of them add to Recent.
- In Browse, a single click on a book or chapter opens it to read without changing the selection; a
  book opens at chapter 1. Double-clicking a chapter selects all of it. Clicking verses selects them,
  with Ctrl and Shift as today, and scrolls to the verse clicked.
- Clicking a verse number in the reading pane selects that verse. Ctrl+click adds or removes a verse;
  Shift+click selects a range from the last verse clicked; Ctrl+Shift+click adds a range. The open
  chapter and its scroll position do not change.
- Browse highlights the open chapter and the selected verses.

### 3.4 Reading

- **Chapter** view (the default) shows the whole open chapter with selected verses marked by a blue
  bar and a faint blue tint. Setting the selection scrolls to the first selected verse.
- **Selected verses** view shows only the selection, grouped under headings as the preview does today.
  With nothing selected it says so. Opening a chapter from Browse or with the previous/next buttons
  switches to Chapter view.
- When there is a selection, a row above the text lists its passages. Clicking one opens its chapter
  and scrolls to it, or in Selected verses view just scrolls to it. × removes it. Neither × nor
  **Clear** moves the open chapter.
- Previous and next chapter buttons are side by side, left of the title. They carry on across books and are disabled at Genesis 1 and
  Revelation 22.
- A passage that spans chapters opens at its first chapter; its verses are marked in each chapter.
- Clicking a word looks it up in Strong's. Dragging selects words to highlight. Both work in both
  views.
- The right-click menu keeps its commands, which act on the selected verses and are disabled when
  there are none. **Clear** clears the selection.
- PgUp/PgDn, ↑/↓ and Home/End scroll the reading pane, under the same rules as today for when a text
  box has the focus.
- **Ctrl −** and **Ctrl +** change the reading text size.
- **Esc** clears the verse box, its errors and the selection, and leaves the chapter open. As today,
  it first closes an open suggestion list, dialog or toolbar, or clears the search box it is in.
- On starting, the last open chapter is reopened (Genesis 1 the first time) with no selection.

### 3.5 Presenting

- The app starts with no display window. **Present** opens it on the chosen monitor and sends the
  selection. It always starts unblanked and with Follow off.
- While there are no verses on the display, it shows the app's logo with "Bible Display" under it, on
  the display's background and in its heading font and color. Verses replace it. While blanked it shows the logo in place of the verses.
  (Added 2026-12-14 at the user's request, in place of an empty background.)
- With more than one monitor connected, the toolbar has the list of monitors beside **Present**, also
  while presenting. It is the same choice as in Text style. (Added 2026-12-14 at the user's request.)
- "This screen" is the monitor the study window is on, whichever one that is. Automatic uses the first
  other monitor. Every monitor but this one is filled. On this one the display has a title bar, can be
  moved and resized, and reopens where the user left it.
- With only one monitor, or when "this screen" is chosen, the display opens in an ordinary window, as
  now.
- **Stop**, closing the display window, or quitting the app ends presenting. Stopping closes the
  window, so that monitor's Windows desktop shows; Help says to use **Blank** for a short pause.

While presenting, **Present** is replaced by a bar under the toolbar:

| Control | What it does |
|---|---|
| `On display: …` | The passages on the display, or "nothing"; adds "(blank)" while blanked |
| **Send to display**, Ctrl+Enter | Replaces what is on the display with the current selection |
| **Follow** | Sends the selection now, then again whenever it changes |
| **Blank**, B | Hides the verses and shows the logo, or brings them back. Sending does not unblank |
| **▲ ▼** | Scroll the display by a page |
| **A− A+** | Change the display's text size |
| **Stop** | Ends presenting |

- **Send to display** stands out whenever sending would change the display. It is disabled while
  Follow is on.
- Ctrl+Enter sends the selection even from a text box, without submitting what is typed there. It does
  nothing when not presenting. **B** does nothing when not presenting or when typing.
- Sending an empty selection brings back the logo. With Follow off, Esc leaves the display alone; with
  Follow on, it brings back the logo.
- With Follow off, nothing the user does with chapters, search, Browse, lists, the selection or
  Strong's changes the display. Exceptions, all deliberate: the bar's own controls, the Display text
  settings, and highlights added to or removed from verses that are on the display, which appear there
  at once.
- **Strong's**: **Show on display** stays in the Strong's section. When ticked, the open entry is part
  of what is sent, and the looked-up word is tinted if its verse is on the display. With Follow on,
  looking up a word or changing the tick takes effect at once; with Follow off, at the next send.
- **Display section**: a small live picture of the display at the top of the Study column, shown only
  while presenting. It is today's preview without word lookup, highlighting or the right-click menu.
  The mouse wheel and scrollbar scroll the display.

### 3.6 Appearance

- **Light** is the first-time default: white panes, grey surroundings, blue buttons. **Dark** has
  light text on dark panes, with a lighter red for Jesus' words. The switch applies to the whole study
  window, including its dialogs, and never to the display.
- In the reading pane a highlight is a translucent tint **behind** the words, so the letters keep
  their normal color and contrast. A tint too close to the page color to notice (white on Light, black
  on Dark) also gets a thin outline. The display keeps colored letters. The saved highlights are the
  same and need no conversion.
- Body text, red letters and verse numbers have a contrast of at least 4.5:1 against the page, and
  against every highlight tint and the selection tint, in both looks.
- **Text style** opens a dialog with two tabs:
  - **Reading**: font, size, verse numbers on or off, and paragraph or separate lines. Colors come
    from Light or Dark. Defaults: Georgia, 18 px, numbers on, separate lines.
  - **Display**: today's style settings and monitor choice, working as they do now. The saved settings
    are kept.

### 3.7 What is remembered

Saved between sessions: the folded state of each column and section, Light or Dark, Chapter or
Selected verses view, the reading text settings, and the open chapter. Present and Follow are never
remembered. Existing lists, highlights, search settings, display styles and monitor choice carry over.

### 3.8 Errors

- If a chapter or selection cannot be loaded, the reading pane says so. The previous selection and
  the display stay as they were.
- If loads finish out of order, only the newest request is used.
- If the display's monitor is unplugged, the display moves to another extra monitor or to a window, as
  now, and presenting continues.
- Unreadable saved settings fall back to their defaults.

## 4. Design

The control window is reshaped rather than replaced. Search, the parser, the suggestion list, the
Browse lists, Imported, Recent, Strong's and Export keep their components and logic.

### 4.1 State

`ControlScreen.tsx` is already large and holds everything, so its state is divided by purpose:

| Unit | Responsibility |
|---|---|
| `shared/chapters.ts` | Previous and next chapter across books; the reference for a whole chapter |
| `control/useReading` | The open chapter and its verses, the view, and what to scroll to |
| `control/useSelection` | The chosen passages and their loaded verses; set, remove, clear, reload |
| `control/usePresenting` | Whether presenting, Follow, blank, and the snapshot on the display |
| `shared/presenting.ts` | Pure rules: what a send contains, and whether it would change the display |

`usePresenting` is the only code that calls `api().present`. It holds a **snapshot** of what was last
sent, not a reference to the selection; that is what keeps private reading private. After a highlight
changes, it reloads the verses in its own snapshot and sends those.

### 4.2 Components

| Component | Change |
|---|---|
| `ControlScreen` | Becomes the layout, connecting the units above |
| `ReadingPane` | New: header, passage row, chapter text, clicks, dragging, menu |
| `ReadingView` | New: draws verses with theme colors, marker highlights and the selection mark |
| `PresentBar` | New: the controls in 3.5 |
| `Section` | New: a folding section, used in both columns |
| `TextStyleDialog` | New: two tabs; Display holds today's `StylePanel` and `MonitorSelect` |
| `PreviewPanel` | Becomes the Display section; selecting, lookup and the menu move to `ReadingPane` |
| `SidePanel` | Kept for both columns |
| `SelectedList` | Removed; the passage row replaces it |
| `DisplayScreen`, `VerseView`, `DisplayLayout` | Unchanged |

`ReadingView` writes the same `data-verse-key` and `data-offset` attributes as `VerseView`, so the
existing code for word lookup and highlight selection works on it unchanged.

Light and Dark are two sets of CSS variables on the study window's root element. Colors now fixed in
`control.css` move into those variables.

### 4.3 Main process

- The display window is created by a new `startPresenting` request instead of at startup, and closed
  by `stopPresenting`. The main process reports when the display window has closed, so the study
  window is right even if it was closed some other way.
- The existing rules for choosing and placing the window are reused.
- A whole chapter is loaded with the existing `loadGroups` request.
- `UserDb` gains the settings in 3.7, stored in the existing `settings` table. No table changes.

## 5. Testing

- Existing tests for search, the parser, suggestions, lists, Browse selection and the display pass.
  They are changed only where this spec changes the behavior they describe.
- **Unit**: chapter steps at book boundaries and both ends of the Bible; send contents and the
  "would change" rule; settings defaults and bad saved values; contrast of text on every tint in
  both looks.
- **Component**:
  - The key test: with Follow off, opening chapters, searching, selecting, looking up words, pressing
    Esc and using Browse make no call to `present`.
  - Send, Follow on and off, Blank, Stop, and Ctrl+Enter from a text box.
  - A highlight on a displayed verse reaches the display, while an unsent selection does not.
  - Out-of-order loads; a failed load keeps the previous selection.
  - Chapter and Selected verses views, the passage row, and verse-number clicks with Ctrl and Shift.
  - Folding is remembered, and Ctrl+F opens a folded column and section.
- **Real app**: starting with one and with two monitors, Present and Stop, unplugging a monitor while
  presenting, highlights in both looks, and reading and searching while the display is watched.

Help and the README are rewritten to match, including the changed meaning of PgUp/PgDn, Esc and
Ctrl −/+.

## 6. Build order

Each step leaves a working app with its tests passing.

1. **Study layout and reading**: columns, sections, the reading pane, and marker highlights in the
   Light look. Until step 2, the display still opens at startup and shows the selection, as now, and
   the Display section is always shown so it can be scrolled. Until step 3, **Text style** opens
   today's style settings and monitor choice.
2. **Presenting**: Present, the bar, Follow and the snapshot; the Display section shows only while
   presenting.
3. **Appearance**: Dark, and the Text style dialog.
4. **Help, README and the real-app checks.**
