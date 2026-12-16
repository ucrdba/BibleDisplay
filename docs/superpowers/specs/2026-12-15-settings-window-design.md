# Settings window: design

Date: 2026-12-15. Branch: `feature/cross-references`. This builds on the cross-references feature
(`2026-12-15-cross-references-design.md`) and changes what a cross-reference click does.

## 1. Why

During the real-app check of cross-references, the user found that putting a reference on the second
monitor took two clicks: the reference opened it on the main screen only, and **+** then added it.
The user wants Follow to decide what reaches the display, and wants to choose how a click behaves. A
Settings window gathers those choices in one place, along with the existing audio auto-continue
choice.

## 2. Scope

In:
- A **Settings** pop-up panel, opened from a button in the top row.
- Three new saved choices: what a click does on a cross-reference, a search result, and a verse in
  Browse.
- The existing audio choice "go on to the next chapter", shown in Settings as well as in Audio settings.
- A Help section.

Out (ideas for later, not built now):
- Recent and Imported list clicks.
- How many cross-references to list first, and hiding weak ones.
- Display choices: the reference heading, red letters, and the start-up screen.
- Start-up choices: reopening the last passage, and how Follow starts.
- A separate Settings window (an OS window rather than a pop-up panel).

## 3. The panel

- A **Settings** button in the top row, between **Text style** and **Help**, opens it.
- It is a pop-up panel in the same style as Text style and Audio settings (`help-overlay`,
  `role="dialog"`, `aria-modal="true"`, `aria-label="Settings"`), titled **Settings**.
- Every change applies and is saved at once. There is no OK or Cancel.
- **Close** and Esc shut it.

Contents, in this order:

**When I click…**
- **A cross-reference:** ◉ Show it instead ○ Add it to the selection
- **A search result:** ◉ Show it instead ○ Add it to the selection
- **A verse in Browse:** ◉ Select only that verse ○ Add it to the selection

**Audio**
- ☐ **Go on to the next chapter when one ends.**

Each line is a radio-button group with a visible group label. The defaults (◉) are the app's behaviour
before this change, except for the cross-reference click (see §4).

## 4. What each choice does

The common rule in every mode: a click also opens the passage in the reading pane at its first verse, with
the text in front, the way a search hit opens today (Browse keeps scrolling to the clicked verse, as now).
Changing the selection is what reaches the display, and Follow decides that as it does everywhere else.
Clicking a cross-reference never changes which verse the Cross-references section lists, so the list stays
put while the user works down it.

**Show it instead** / **Select only that verse** (the defaults):
- *Cross-reference:* the reference becomes the whole selection, and the reading pane opens at it, the
  same path a search hit takes. It is not added to Recent.
  - This is a change from the cross-references spec §8, where a click read the reference without
    touching the selection. With Follow ticked, one click now puts it on the display.
  - With Follow off, the display does not change until the user sends.
- *Search result:* as today. The clicked result, or every highlighted result after a Ctrl or Shift
  click, replaces the selection.
- *Browse verse:* as today. A plain click selects only that verse, Ctrl+click toggles a verse, and
  Shift+click selects a range.

**Add it to the selection:**
- *Cross-reference:* the target is added at the end of the selection, the same as **+** today. A
  passage it touches is joined with it. If it is already selected, the selection stays as it is.
  - The **+** buttons are hidden in this mode, since a click does the same.
- *Search result:* every result highlighted after the click is added to the selection. A result
  already selected stays as it is. Ctrl and Shift still choose which rows are highlighted.
  - A Ctrl+click that un-highlights a row does not remove that verse from the selection. Passages
    are removed with the × in the verse list.
- *Browse verse:* a plain click adds the verse. A verse already selected stays selected, so a second
  plain click does nothing. Shift+click and Ctrl+click work as today: Shift selects a range, and
  Ctrl toggles a verse in or out.

In **Add** mode, clicking something already in the selection never removes it.

## 5. Saving

- The three click choices are new fields in the study-window settings (`StudyPrefs`), which are saved in
  the user settings database with Follow and the theme:
  ```ts
  clicks: {
    crossRef: 'show' | 'add'   // default 'show'
    search: 'show' | 'add'     // default 'show'
    browse: 'only' | 'add'     // default 'only'
  }
  ```
  `normalizeStudyPrefs` fills in a missing or bad `clicks` object, or a missing or bad field inside
  it, from the defaults, so settings saved by earlier versions load unchanged.
- The audio checkbox reads and writes the existing `AudioPrefs.autoContinue` through the existing
  `setAudioPrefs` call. Settings and Audio settings show the same value, and a change in one shows in
  the other.

## 6. Parts

- **`src/renderer/src/control/SettingsDialog.tsx` (new):** the panel. It has props for the current
  click choices, `autoContinue`, a change callback for each, and `onClose`. It holds no state of its
  own beyond what it is given.
- **`src/shared/studyPrefs.ts`:** the `clicks` type, its default and its normalising.
- **ControlScreen:**
  - A **Settings** button and the panel's open state.
  - The cross-reference click picks between the show path and the add path.
  - The search click picks between replacing and adding.
  - The Browse click passes the mode to the selection.
- **The selection's click rule** (`pickerClick` in `src/shared/pickerSelection.ts`, used by
  `useSelection.pick`): an option makes a plain click add the verse instead of replacing the
  selection. A verse already selected stays as it is. Ctrl and Shift are unchanged.
- **CrossRefsPanel:** a prop hides the **+** buttons.
- **AudioSettings:** unchanged. It still has its own checkbox for the same setting.
- **HelpPanel:**
  - A **Settings** section that lists the choices.
  - The Cross-references section says that a click shows the reference, or adds it in Add mode, and
    that Follow decides whether the display changes.

The display window is unchanged.

## 7. Testing

- **`normalizeStudyPrefs`:** a missing, bad or partly bad `clicks` value gives the defaults for the bad
  parts, and good values are kept.
- **SettingsDialog:**
  - Each radio group reports its new value.
  - The audio checkbox reports its value.
  - Close and Esc call `onClose`.
  - The panel shows the values it is given.
- **pickerClick with the add option:**
  - A plain click adds the verse, and a verse already selected stays.
  - Ctrl still toggles, and Shift still makes a range.
  - Without the option, the behaviour is unchanged.
- **Study window, with the fake api:**
  - **Cross-reference, show:** the reference replaces the selection and the reading pane opens at it.
    While presenting with Follow ticked, the display is sent the new selection. With Follow off,
    nothing is sent.
  - **Cross-reference, add:** the click appends the reference, a second click changes nothing, and
    there are no **+** buttons.
  - **Search, add:** a click appends; a Ctrl or Shift click appends the highlighted results.
  - **Browse, add:** a plain click appends.
  - **Saving:** a choice made in Settings is saved through `setStudyPrefs` and survives reopening the
    study window.
  - **Audio:** the Settings checkbox calls `setAudioPrefs({ autoContinue })`.
- **Help:** it contains the Settings section.
- **Real app,** with the user watching, on a copy of their settings: each choice in both modes, and a
  cross-reference click while presenting with Follow ticked.
