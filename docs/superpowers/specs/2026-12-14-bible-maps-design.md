# Bible Maps — Design Spec

**Date:** 2026-12-14
**Status:** Draft, for review

## 1. Purpose

Let a teacher find a Bible map, study it in the study window, and show it to the class on the
display, with the same privacy rules as verses. This is the first half of the user's choice C;
clicking place names in verses comes later with its own design.

## 2. Scope

**In scope**
- 81 maps bundled in the installer: the 52 Biblica Open Bible Maps on Wikimedia Commons (all
  CC BY-SA 4.0), and 29 maps of G. A. Smith's *Atlas of the Historical Geography of the Holy Land*
  (1915), drawn by J. G. Bartholomew (public domain). Of the Smith files, the ones named as the 1915
  edition are used, the sharpest where there are several; library scans are used only for maps with
  no such file. Duplicates and maps of later times (the Crusades, Constantine, the modern state) are
  left out. `maps.json` (4.1) holds the final list.
- A **Maps** section in the Study column: maps for the chapter being read, and all maps by period.
- A map tab in the reading pane, with zoom and drag.
- Showing a map on the display through Present, Send and Follow.
- The tooling that downloads, checks and shrinks the maps, and the license notices.

**Out of scope**
- Clicking place names in verses, and searching for places on maps.
- Drawing on maps, routes or markers, and maps from other sources.
- More than one map open at once, and verses and a map on the display together.

## 3. Behavior

### 3.1 Maps section

- A new section, **Maps**, in the Study column above Strong's. It folds like the other sections and
  its state is remembered. It is open the first time.
- **For <chapter>**: while the reading pane has a chapter open that one or more maps are tagged with,
  those maps are listed at the top, best match first (3.6). With no match, this part is not shown.
- **All maps**: every map, grouped by period, in this order: Patriarchs and Exodus · Tribes and
  Judges · Kings and Prophets · Empires and Exile · Life of Jesus · Acts and the Letters · The Holy
  Land. Each item shows its title and its source ("Biblica" or "Smith 1915").
- A filter box above All maps narrows the list to titles containing the typed words, ignoring case.
  It does not filter For <chapter>.
- Clicking a map selects it and shows a small preview under the lists, with **Open** and, only
  while presenting, **Show on display**. Double-click or Enter opens it.
- If the catalog cannot be read, the Maps section is not shown.

### 3.2 Map tab

- **Open** adds a tab **Map: <title>** to the reading pane, beside the chapter's tab, and brings it to
  the front. Opening another map replaces it: there is at most one map tab.
- The map first appears whole, fitted to the pane. The mouse wheel zooms toward the pointer;
  dragging moves the map. Buttons **+**, **−** and **⤢** (whole map) sit in a corner. Zoom runs from
  the whole map to 4× the picture's own pixel size on screen, and the map cannot be dragged
  entirely out of view.
- The map's credit line (3.7) is shown along the bottom of the tab.
- Clicking the chapter's tab brings the text to the front; the map keeps its zoom and position. **✕**
  on the map tab closes it.
- Setting the selection from the verse box, search, Lists or Browse brings the chapter tab to the
  front. The map tab stays open.
- **Esc** with the map tab in front brings the chapter tab to the front and does nothing else. With the
  chapter tab in front, Esc does what it does today.
- The open map, its zoom and position, and which tab is in front are remembered between sessions.
- If the picture cannot be loaded, the tab says "This map could not be loaded" and the rest of the
  app works as normal.

### 3.3 Showing a map on the display

The binding rule from the study window stays: with Follow off, nothing the user does with maps
changes the display until they send it.

- **Send to display** sends what is in front in the reading pane: the map tab sends the map with the
  view being looked at; the chapter tab sends the selected verses, as now. **Present** starts with
  what is in front, in the same way.
- **Show on display** in the Maps section opens the map and sends it in one step.
- Send shows that it would change the display when the map or its view differs from what is on the
  display, or when the display shows verses and the map tab is in front (and the other way round).
- With **Follow** on, the display follows the view as the user zooms and drags, at most 10 times a
  second, and also follows switching between the map tab and the chapter tab.
- The display shows the part of the map the user is looking at, fitted to its own screen: everything
  in the user's view is visible, and any extra space shows more of the map around it. Only where the
  map itself ends does the display's background color show.
- The map replaces the verses; the Strong's band is hidden. The credit line is shown small in a
  bottom corner, in the display's verse color at reduced opacity.
- **Blank** shows the logo, and **Stop** works as now. ▲ ▼ and A− A+ are disabled while a map is on
  the display.
- The Present bar reads **On display: Map: <title>**, with "(blank)" while blanked.
- The Display section's small picture shows the map as the display does.
- If the display cannot load the picture, it shows the logo.

### 3.4 Help, README and notices

- Help gains a **Maps** section covering 3.1–3.3. The README lists the feature.
- A new `MAPS-LICENSE.txt` is installed beside `LICENSE.txt`. It states that the Biblica maps are
  © 2019 Biblica, Inc., under CC BY-SA 4.0, available free at www.biblica.com and open.bible, and
  that they were reduced in size and converted to JPEG and otherwise not changed; that the Smith
  maps are in the public domain; and that the rest of Bible Display stays under `LICENSE.txt`.
- Help's copyright paragraph adds one sentence pointing to `MAPS-LICENSE.txt`.

### 3.5 Catalog

`resources/maps/catalog.json` lists every map:

| Field | Meaning |
|---|---|
| `id` | Short stable name, also the picture's file name: `<id>.jpg` |
| `title` | Shown in lists and the tab |
| `source` | `biblica` or `smith1915` |
| `period` | One of the seven periods in 3.1 |
| `credit` | The credit line (3.7) |
| `width`, `height` | Size of the shipped picture in pixels |
| `chapters` | Tags: ranges of chapters this map covers (3.6) |

### 3.6 Chapter tags and matching

- A tag is a book and a range of chapters, e.g. Acts 13–14 or Exodus 12–19, with a weight: **1**
  when the map is about that passage (e.g. "Acts 13"), **2** when the passage is one of several on a
  broader map (e.g. "Paul's Journeys" for Acts 13–28).
- A map matches a chapter when one of its tags includes it. Matches are listed by weight, then by
  the order in the catalog.
- Tags are written by hand in `data/maps/maps.json`, from each map's title and contents.

### 3.7 Credit lines

- Biblica: `Map: Biblica, Inc., open.bible, CC BY-SA 4.0`.
- Smith: `Map: G. A. Smith and J. G. Bartholomew, Atlas of the Historical Geography of the Holy Land, 1915`.

## 4. Design

### 4.1 Preparing the maps

- `data/maps/maps.json`, written by hand: for each map its `id`, Wikimedia Commons file name,
  title, source, period, expected license (as Commons reported it when the entry was written), and
  chapter tags.
- `npm run import-maps` (`data/import-maps.ts`), following `import-kjv` and `import-strongs`:
  1. For each entry, asks the Commons API for the file's license and stops with an error if it is not
     the entry's expected one.
  2. Downloads the original once into `data/source/maps/` (not in git), with a descriptive
     User-Agent and no personal details.
  3. Shrinks it so its longer side is at most 3000 pixels, and writes `resources/maps/<id>.jpg` at
     JPEG quality 85, using `sharp` (a new devDependency only; not shipped).
  4. Writes `resources/maps/catalog.json` from `maps.json` and the shipped pictures' sizes.
- The pictures (~130 MB) are not committed; `catalog.json` is. `.gitignore` gains
  `resources/maps/*.jpg` and `data/source/maps/`.
- `npm run dist` first runs a check that every map in the catalog has its picture, and fails if not.
- `electron-builder` ships `resources/maps/` and `MAPS-LICENSE.txt` with the app, alongside
  `bible.db` and `LICENSE.txt`.

### 4.2 Units

| Unit | Responsibility |
|---|---|
| `shared/maps.ts` | Catalog types, validating a loaded catalog, chapter matching, the filter, periods |
| `shared/mapView.ts` | Pure view math: zoom toward a point, limits, dragging, and fitting a view to another screen shape |
| `main/mapCatalog.ts` | Reads the catalog at startup; serves pictures through a custom `bible-map://` scheme |
| `control/MapsPanel.tsx` | The Maps section |
| `control/MapViewer.tsx` | The zoomable map, used by the map tab |
| `control/useMapTab.ts` | The open map, its view, which tab is in front; remembered |
| `verse/MapDisplay.tsx` | The map as the display and its small picture draw it, with the credit line |

A **map view** is `{ cx, cy, w, h }`: the centre of the part being looked at, and its width and
height, all as fractions of the map's width and height. The display chooses the largest scale at
which all of that part fits its own screen, centred on it, so the view survives different screen
shapes and resolutions. What the display receives (`DisplayMap`) is the map's id, title, credit and
size with the view, so the display needs no catalog.

### 4.3 Changes to existing units

- `DisplayState` gains `map: DisplayMap | null`. When it is set, `DisplayLayout` draws `MapDisplay`
  instead of the verses and hides the Strong's band; Blank still shows the logo.
- `shared/presenting.ts`: a `Shown` snapshot may hold a map view; `wouldChange` and `shownLabel`
  include it.
- `usePresenting` receives "what is in front" (selected verses or map view) as its `next`. Follow
  updates for map views are limited to 10 a second.
- `panels.ts` gains `maps`. Study settings gain the open map, its view, and the tab in front.
- `ReadingPane` gains the tab strip; the chapter view is unchanged.
- Esc handling checks the map tab first (3.2).
- ▲ ▼ and A− A+ in the Present bar are disabled while a map is shown.

### 4.4 Errors

- Missing or unreadable catalog: the Maps section is hidden; nothing else changes.
- A catalog entry that fails validation is left out, the rest load.
- Missing picture: the map tab says it could not be loaded; the display and its small picture show
  the logo.
- A remembered map that no longer exists in the catalog is forgotten at startup.

## 5. Testing

- **Unit**: catalog validation (good, bad entries, missing file); chapter matching and ordering;
  the filter; view math (zoom toward a point, limits, dragging, fitting to wider and narrower
  screens); `wouldChange` and `shownLabel` with maps.
- **Data**: `catalog.json` lists every map in `maps.json`, with unique ids, valid periods and sources; every tag names
  a real book and chapters within it; when the pictures are present, each exists and matches its
  stated size (skipped when they are not, as with `bible.db`).
- **Component**:
  - The key test: with Follow off, opening, zooming and dragging a map, and switching tabs, make no
    call to `present`.
  - Send and Present send what is in front; Show on display; Follow follows the view and the tab.
  - The Maps section: For <chapter> follows the open chapter, the filter, select, Open, double-click.
  - The map tab: open, replace, close, Esc, selection from elsewhere brings the chapter tab forward.
  - The display and its small picture draw the map, the credit line, and the logo while blanked;
    ▲ ▼ and A− A+ are disabled.
- **Real app** (on screen, with the user watching): open a map, zoom, send it, Follow on, and check
  the display on the second monitor; start the installed build with the maps from the installer.

## 6. Build order

Each step leaves a working app with its tests passing.

1. **Map data**: `maps.json` with every entry and its tags, `import-maps`, the catalog, the license
   check, the `dist` check, packaging and `MAPS-LICENSE.txt`.
2. **Maps section and map tab**: catalog loading, the `bible-map://` scheme, the section, the tab and
   the viewer.
3. **Display**: map views through Present, Send and Follow, the display and its small picture.
4. **Help, README and the real-app checks.**
