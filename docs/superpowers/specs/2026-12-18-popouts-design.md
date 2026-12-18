# Pop-out windows — design

Date: 2026-12-18. Branch: `feature/popouts` (from `feature/commentary`; merges after it).

## Goal

A teacher can open any section of the study window in its own window — for example Commentary on a second screen, or
Strong's beside the main window — and keep working in it exactly as in the study column.

## What can pop out

Every section of both side columns:

- Find column: **Browse**, **Search**, **Lists**.
- Study column: **Display** (the preview), **Maps**, **Strong's**, **Cross-references**, **Commentary**.

The verse box at the top of the Find column, the reading pane, the top row, and every dialog (Settings, Export, Text
style, Help, audio settings, lesson export, videos) stay in the main window.

## How it looks and behaves

- Each section header gets a small **⧉** button (title "Pop out", accessible name "Pop out <section>") beside its fold
  button. Clicking it moves the section into its own window titled "<Section> — Bible Display".
- Where the section was, the main window shows a **placeholder strip**: the section's title, "In its own window", and two
  buttons — **Show** (brings that window to the front) and **Bring back** (closes it and puts the section back in the
  column, open). Closing the pop-out window is the same as **Bring back**.
- A popped-out section works exactly as in the column: same component, same state, same clicks (a cross-reference
  click still changes the passage in the main window; Maps and Strong's can still put things on the display; Lists'
  menus work; Search results add to the selection).
- The pop-out follows the main window's Dark/Light theme and text sizes, live.
- Window-wide keyboard shortcuts (Page Down / Page Up, the lesson keys, F1 for Help and the others the study window
  handles) work when a pop-out has focus, except while typing in a text box — the same rule as the main window.
- **Display** exists only while presenting. A popped-out Display preview's window closes when presenting stops and
  reopens in the same place the next time presenting starts; it stays "popped out" meanwhile.
- If every section in a column is popped out, the column shows only placeholder strips; the existing column edge and fold
  strip let the user narrow or fold it.
- Folding: a popped-out section is not folded or unfolded from the main window; its pop-out always shows it open.

## Windows

- A pop-out is a child window of the main window: it stays in front of the main window, minimizes and restores with it,
  and closes when the app closes. It is not "always on top" of other programs.
- The main window opens it with `window.open('about:blank', 'popout:<panel>', …)`; the section is drawn into it with a
  React portal, so it remains part of the main window's React tree and state.
- The main process's window-open handler (today: deny everything) allows only `about:blank` with a frame name
  `popout:<panel>` where `<panel>` is one of the eight poppable panel names; everything else is still denied. The pop-out
  gets the main window as parent, the app icon, `autoHideMenuBar`, and the same navigation lock
  (will-navigate prevented, its own window.open denied). It keeps the web preferences it inherits from the main window:
  it is part of the main window's page, which can only draw into it while both share one renderer process.
- Code inside a section that listens on, measures or creates things in "the window" or "the document" uses the window
  the section is drawn in (a `PanelWindow` context giving `window`/`document`; the main window by default). Known cases:
  the click-elsewhere-to-close menus (SelectableList, LessonList, ReadingPane's menu if it is used by a section),
  ResizeObserver users, `instanceof` checks against element classes, and focus handling. Every poppable section is checked.
- The app's stylesheets are copied into the pop-out's document (the `<style>`/`<link>` elements of the main document,
  kept in step in development when Vite updates them), and the portal root carries the same theme variables as the
  main window's `.control` element.
- Key events in a pop-out are passed to the study window's own key handler, with the same "not while typing" rule.

## Placing and remembering

- Saved per panel in `user.db` (`settings` key `popouts`): whether it is popped out, and its last bounds (x, y, width,
  height). Normalized on read: unknown panels and bad numbers are dropped; damaged JSON means nothing is popped out.
- Moving or resizing a pop-out saves its bounds (debounced, not on every pixel). **Bring back** and closing clear
  "popped out" but keep the bounds.
- Where a pop-out opens:
  1. Its saved bounds, if their title bar lies on a connected monitor that is **not** the one the display window is
     using while presenting.
  2. Otherwise beside the main window on the main window's monitor, at a default size for the panel (about 420 × 600;
     Display and Maps wider), kept inside that monitor's work area.
  The rule is a pure function using the same `isOn` test the display window uses.
- The user may drag a pop-out onto the projector's monitor deliberately; it is not moved back. Only reopening (restart,
  or Display reopening on the next present) avoids that monitor.
- On start, sections that were popped out reopen in their windows once the main window has loaded.

## Errors

- If `window.open` returns nothing, the section stays in the column and the main window shows a short note: "Couldn't
  open a separate window." The setting is not saved as popped out.
- Damaged saved settings: every section starts in the main window.
- Closing the main window closes all pop-outs; their "popped out" state is kept for the next start.

## Testing

- Unit tests: the placement rule (saved spot used; missing monitor; the display's monitor while presenting; first
  time; clamping to the work area) and normalizing the saved settings.
- Renderer tests: the ⧉ button, the placeholder strip with Show and Bring back, closing the window brings the section
  back, a column with every section popped out, a failed `window.open` keeps the section and shows the note, the Display
  pop-out closing when presenting stops and reopening when it starts again. (jsdom: `window.open` stubbed with a
  same-document iframe window.)
- End-to-end (Playwright, real app, temporary user-data folder): pop out Commentary and check it follows a clicked verse;
  pop out Lists and check its menu opens and closes; press Page Down in a pop-out and check the reading moves; restart and
  check the pop-outs come back where they were; Bring back.

## Documentation

- Help: a "Pop-out windows" topic and one sentence in "The window".
- README: a bullet under Studying.
- Instruction videos are not changed.

## Out of scope

- Popping out the reading pane, the verse box, or dialogs.
- Several sections in one window, or tabs.
- Keeping a pop-out on top of other programs.
