# Bible Maps Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Bundle 81 Bible maps with the app, let the user find them in a Maps section, study them in a zoomable tab in the reading pane, and show them on the display under the same Send/Follow rules as verses.

**Architecture:** A one-time script (`npm run import-maps`) checks each map's license on Wikimedia Commons, shrinks it to a JPEG and writes `resources/maps/catalog.json`. The main process reads the catalog and serves pictures through a `bible-map://<id>/` scheme. The study window holds the open map and its view (`{cx, cy, w, h}` fractions of the map); the display receives a `DisplayMap` (id, title, credit, size, view) and fits that view to its own screen.

**Tech Stack:** Electron 44 + electron-vite, React 19, TypeScript, better-sqlite3, Vitest 5 with jsdom; `sharp` (devDependency, import script only).

**Spec:** `docs/superpowers/specs/2026-12-14-bible-maps-design.md`

## Global Constraints

- Run tests with `npm test` (never plain `vitest`): `npm test -- <files>` for some files. Typecheck with `npm run typecheck`.
- Code style: no semicolons, single quotes, 2-space indent, lines up to ~130 columns. The working copy uses CRLF line endings; keep each file's existing endings.
- Binding rule: with Follow off, nothing the user does with maps (opening, zooming, dragging, switching tabs, closing) may change the display until they send it.
- Credit lines, exactly: Biblica `Map: Biblica, Inc., open.bible, CC BY-SA 4.0`; Smith `Map: G. A. Smith and J. G. Bartholomew, Atlas of the Historical Geography of the Holy Land, 1915`.
- Pictures: longer side at most 3000 px, JPEG quality 85. Closest zoom: one map pixel = 4 screen pixels. Follow sends map moves at most 10 times a second (every 100 ms).
- Requests to Wikimedia send the User-Agent `map-import-script/1.0` and no personal or project details.
- The map pictures (`resources/maps/*.jpg`) are never committed; `resources/maps/catalog.json` is.
- Never run `npm run dist` (it bumps the version); never open an app window (visible or hidden) unless the task says the user is watching and has agreed.
- Never add `.idea/` or `commands.txt` to git.
- Every commit message ends with a blank line and `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.

## File Structure

| File | Responsibility |
|---|---|
| `src/shared/maps.ts` (new) | Map types, periods, credit lines, catalog validation, chapter matching, filter, grouping, `mapUrl`, `toDisplayMap` |
| `src/shared/mapView.ts` (new) | Pure view math: cameras, zoom toward a point, drag, limits, fitting a view to a box, saved-view check |
| `data/maps/maps.json` (new) | Hand-written list of the 81 maps: Commons file, title, period, license, chapter tags |
| `data/lib/maps/sourceList.ts` (new) | Checks the hand-written list; turns an entry into a catalog entry; reads a JPEG's size |
| `data/import-maps.ts` (new) | Downloads, license-checks, shrinks, writes the pictures and the catalog |
| `scripts/check-maps.mjs` (new) | Fails when a catalog picture is missing; run before building an installer |
| `MAPS-LICENSE.txt` (new) | The maps' terms, shipped beside `LICENSE.txt` |
| `src/main/mapCatalog.ts` (new) | Reads the catalog; maps a `bible-map://` address to a picture file |
| `src/renderer/src/control/MapViewer.tsx` (new) | The zoomable map in the reading pane |
| `src/renderer/src/control/MapsPanel.tsx` (new) | The Maps section |
| `src/renderer/src/control/useMapTab.ts` (new) | The open map, its view, the tab in front; remembered |
| `src/renderer/src/verse/MapDisplay.tsx` (new) | The map as the display and its small picture draw it |
| `src/shared/presenting.ts`, `types.ts`, `studyPrefs.ts`, `panels.ts`, `ipc.ts`, `api.ts` | Gain map fields |
| `src/main/index.ts`, `ipc.ts`, `userDb.ts`, `src/preload/index.ts` | Serve the catalog and pictures; remember the Maps section |
| `ReadingPane.tsx`, `ControlScreen.tsx`, `usePresenting.ts`, `PresentBar.tsx`, `PreviewPanel.tsx`, `DisplayLayout.tsx`, `DisplayScreen.tsx`, `HelpPanel.tsx` | Wire the maps in |

---

### Task 1: Map catalog rules

**Files:**
- Create: `src/shared/maps.ts`
- Create: `tests/helpers/fakeMaps.ts`
- Test: `tests/shared/maps.test.ts`

**Interfaces:**
- Produces (used by every later task): `MAP_PERIODS`, `MapPeriod`, `MAP_SOURCES`, `MapSource`, `MAP_SOURCE_LABEL`, `MAP_CREDIT`, `ChapterTag`, `MapEntry`, `MapCatalog`, `MapView`, `DisplayMap`, `validTag(raw): ChapterTag | null`, `validMapEntry(raw): MapEntry | null`, `validateCatalog(raw): MapEntry[]`, `mapsForChapter(maps, chapter): MapEntry[]`, `filterMaps(maps, text): MapEntry[]`, `groupByPeriod(maps): { period: MapPeriod; maps: MapEntry[] }[]`, `mapUrl(id): string`, `toDisplayMap(entry, view): DisplayMap`.
- Test helpers: `EXODUS`, `SMITH_CHRIST`, `PAUL`, `ACTS_13`, `SAMPLE_MAPS`, `sizedResizeObserver(width, height)`.

- [ ] **Step 1: Write the test helpers**

`tests/helpers/fakeMaps.ts`:

```ts
import { MAP_CREDIT, type MapEntry } from '../../src/shared/maps'

export const EXODUS: MapEntry = {
  id: 'biblica-exodus',
  title: 'The Exodus and Conquest of Canaan',
  source: 'biblica',
  period: 'Patriarchs and Exodus',
  credit: MAP_CREDIT.biblica,
  width: 2555,
  height: 3000,
  chapters: [{ bookId: 2, from: 12, to: 19, weight: 1 }],
}

export const SMITH_CHRIST: MapEntry = {
  id: 'smith-time-of-christ',
  title: 'Palestine in the time of Christ',
  source: 'smith1915',
  period: 'Life of Jesus',
  credit: MAP_CREDIT.smith1915,
  width: 1163,
  height: 1848,
  chapters: [{ bookId: 43, from: 1, to: 21, weight: 1 }],
}

export const PAUL: MapEntry = {
  id: 'biblica-pauls-journeys',
  title: "Paul's Journeys",
  source: 'biblica',
  period: 'Acts and the Letters',
  credit: MAP_CREDIT.biblica,
  width: 3000,
  height: 2250,
  chapters: [{ bookId: 44, from: 13, to: 28, weight: 2 }],
}

export const ACTS_13: MapEntry = {
  id: 'biblica-acts-13',
  title: 'Acts 13',
  source: 'biblica',
  period: 'Acts and the Letters',
  credit: MAP_CREDIT.biblica,
  width: 4000,
  height: 3000,
  chapters: [{ bookId: 44, from: 13, to: 13, weight: 1 }],
}

/** Paul's Journeys comes before Acts 13, so ordering by weight is tested. */
export const SAMPLE_MAPS: MapEntry[] = [EXODUS, SMITH_CHRIST, PAUL, ACTS_13]

/** A ResizeObserver that reports one size as soon as it observes, as a real one does after layout. */
export function sizedResizeObserver(width: number, height: number) {
  return class {
    constructor(private readonly cb: ResizeObserverCallback) {}
    observe() {
      this.cb([{ contentRect: { width, height } } as unknown as ResizeObserverEntry], this as unknown as ResizeObserver)
    }
    unobserve() {}
    disconnect() {}
  }
}
```

- [ ] **Step 2: Write the failing tests**

`tests/shared/maps.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  filterMaps,
  groupByPeriod,
  MAP_CREDIT,
  mapsForChapter,
  mapUrl,
  toDisplayMap,
  validateCatalog,
  validTag,
} from '../../src/shared/maps'
import { ACTS_13, EXODUS, PAUL, SAMPLE_MAPS, SMITH_CHRIST } from '../helpers/fakeMaps'

describe('validTag', () => {
  it('accepts chapters inside the book', () => {
    expect(validTag({ bookId: 44, from: 13, to: 14, weight: 1 })).toEqual({ bookId: 44, from: 13, to: 14, weight: 1 })
  })

  it('refuses unknown books, chapters past the end, reversed ranges and other weights', () => {
    expect(validTag({ bookId: 67, from: 1, to: 1, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 1, to: 29, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 5, to: 4, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 0, to: 4, weight: 1 })).toBeNull()
    expect(validTag({ bookId: 44, from: 1, to: 4, weight: 3 })).toBeNull()
    expect(validTag('Acts 13')).toBeNull()
  })
})

describe('validateCatalog', () => {
  it('keeps good entries in order', () => {
    expect(validateCatalog({ version: 1, maps: SAMPLE_MAPS })).toEqual(SAMPLE_MAPS)
  })

  it('leaves out bad entries and repeated ids, keeping the rest', () => {
    const maps = [
      EXODUS,
      { ...PAUL, id: 'Bad Id' },
      { ...PAUL, period: 'Somewhere' },
      { ...PAUL, source: 'other' },
      { ...PAUL, width: 0 },
      { ...PAUL, title: ' ' },
      { ...PAUL, chapters: [{ bookId: 44, from: 1, to: 99, weight: 1 }] },
      { ...EXODUS, title: 'Again' },
      ACTS_13,
    ]
    expect(validateCatalog({ version: 1, maps })).toEqual([EXODUS, ACTS_13])
  })

  it('has no maps when the catalog is not one', () => {
    expect(validateCatalog(null)).toEqual([])
    expect(validateCatalog({ version: 2, maps: SAMPLE_MAPS })).toEqual([])
    expect(validateCatalog({ version: 1 })).toEqual([])
  })
})

describe('mapsForChapter', () => {
  it('lists the maps about the chapter first, then broader ones, then by catalog order', () => {
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 44, chapter: 13 })).toEqual([ACTS_13, PAUL])
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 44, chapter: 20 })).toEqual([PAUL])
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 43, chapter: 3 })).toEqual([SMITH_CHRIST])
  })

  it('finds nothing for a chapter no map is tagged with', () => {
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 1, chapter: 1 })).toEqual([])
    expect(mapsForChapter(SAMPLE_MAPS, { bookId: 44, chapter: 12 })).toEqual([])
  })
})

describe('filterMaps', () => {
  it('keeps titles containing every typed word, ignoring case', () => {
    expect(filterMaps(SAMPLE_MAPS, 'PAUL')).toEqual([PAUL])
    expect(filterMaps(SAMPLE_MAPS, 'palestine christ')).toEqual([SMITH_CHRIST])
    expect(filterMaps(SAMPLE_MAPS, 'christ paul')).toEqual([])
  })

  it('keeps everything for an empty filter', () => {
    expect(filterMaps(SAMPLE_MAPS, '  ')).toEqual(SAMPLE_MAPS)
  })
})

describe('groupByPeriod', () => {
  it('follows the periods in order and leaves out empty ones', () => {
    expect(groupByPeriod(SAMPLE_MAPS)).toEqual([
      { period: 'Patriarchs and Exodus', maps: [EXODUS] },
      { period: 'Life of Jesus', maps: [SMITH_CHRIST] },
      { period: 'Acts and the Letters', maps: [PAUL, ACTS_13] },
    ])
  })
})

describe('mapUrl and toDisplayMap', () => {
  it('addresses a picture by id', () => {
    expect(mapUrl('biblica-acts-13')).toBe('bible-map://biblica-acts-13/')
  })

  it('gives the display what it needs and nothing more', () => {
    const view = { cx: 0.5, cy: 0.5, w: 1, h: 1 }
    expect(toDisplayMap(ACTS_13, view)).toEqual({
      id: 'biblica-acts-13', title: 'Acts 13', credit: MAP_CREDIT.biblica, width: 4000, height: 3000, view,
    })
  })
})
```

- [ ] **Step 3: Run the tests to see them fail**

Run: `npm test -- tests/shared/maps.test.ts`
Expected: FAIL, `src/shared/maps` cannot be found.

- [ ] **Step 4: Write `src/shared/maps.ts`**

```ts
import { BOOKS } from './books'
import type { ChapterRef } from './chapters'

export const MAP_PERIODS = [
  'Patriarchs and Exodus',
  'Tribes and Judges',
  'Kings and Prophets',
  'Empires and Exile',
  'Life of Jesus',
  'Acts and the Letters',
  'The Holy Land',
] as const
export type MapPeriod = (typeof MAP_PERIODS)[number]

export const MAP_SOURCES = ['biblica', 'smith1915'] as const
export type MapSource = (typeof MAP_SOURCES)[number]

export const MAP_SOURCE_LABEL: Record<MapSource, string> = { biblica: 'Biblica', smith1915: 'Smith 1915' }

export const MAP_CREDIT: Record<MapSource, string> = {
  biblica: 'Map: Biblica, Inc., open.bible, CC BY-SA 4.0',
  smith1915: 'Map: G. A. Smith and J. G. Bartholomew, Atlas of the Historical Geography of the Holy Land, 1915',
}

/** Chapters a map covers. Weight 1: the map is about them; 2: they are one part of a broader map. */
export interface ChapterTag {
  bookId: number
  from: number
  to: number
  weight: 1 | 2
}

export interface MapEntry {
  id: string
  title: string
  source: MapSource
  period: MapPeriod
  credit: string
  /** Size of the shipped picture in pixels. */
  width: number
  height: number
  chapters: ChapterTag[]
}

export interface MapCatalog {
  version: 1
  maps: MapEntry[]
}

/** The part of a map being looked at: its centre, width and height, as fractions of the map's width and height. */
export interface MapView {
  cx: number
  cy: number
  w: number
  h: number
}

/** What the display needs to draw a map. */
export interface DisplayMap {
  id: string
  title: string
  credit: string
  width: number
  height: number
  view: MapView
}

const ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/
type Obj = Record<string, unknown>
const isObj = (v: unknown): v is Obj => typeof v === 'object' && v !== null
const posInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v > 0

export function validTag(raw: unknown): ChapterTag | null {
  if (!isObj(raw)) return null
  const { bookId, from, to, weight } = raw
  const book = BOOKS.find(b => b.id === bookId)
  if (!book || !posInt(from) || !posInt(to) || from > to || to > book.chapters) return null
  if (weight !== 1 && weight !== 2) return null
  return { bookId: book.id, from, to, weight }
}

export function validMapEntry(raw: unknown): MapEntry | null {
  if (!isObj(raw)) return null
  const { id, title, source, period, credit, width, height, chapters } = raw
  if (typeof id !== 'string' || !ID.test(id)) return null
  if (typeof title !== 'string' || title.trim() === '') return null
  if (!MAP_SOURCES.includes(source as MapSource) || !MAP_PERIODS.includes(period as MapPeriod)) return null
  if (typeof credit !== 'string' || credit === '' || !posInt(width) || !posInt(height) || !Array.isArray(chapters)) return null
  const tags = chapters.map(validTag)
  if (tags.some(t => t === null)) return null
  return {
    id,
    title,
    source: source as MapSource,
    period: period as MapPeriod,
    credit,
    width,
    height,
    chapters: tags as ChapterTag[],
  }
}

/** The usable maps in a loaded catalog: bad entries and repeated ids are left out. */
export function validateCatalog(raw: unknown): MapEntry[] {
  const list = isObj(raw) && raw.version === 1 && Array.isArray(raw.maps) ? raw.maps : []
  const seen = new Set<string>()
  const out: MapEntry[] = []
  for (const item of list) {
    const entry = validMapEntry(item)
    if (!entry || seen.has(entry.id)) continue
    seen.add(entry.id)
    out.push(entry)
  }
  return out
}

/** The maps tagged with a chapter, closest first: by weight, then by catalog order. */
export function mapsForChapter(maps: MapEntry[], c: ChapterRef): MapEntry[] {
  const scored = maps.flatMap((m, i) => {
    const weights = m.chapters.filter(t => t.bookId === c.bookId && t.from <= c.chapter && c.chapter <= t.to).map(t => t.weight)
    return weights.length > 0 ? [{ m, i, w: Math.min(...weights) }] : []
  })
  return scored.sort((a, b) => a.w - b.w || a.i - b.i).map(s => s.m)
}

/** Maps whose titles contain every typed word, ignoring case. */
export function filterMaps(maps: MapEntry[], text: string): MapEntry[] {
  const words = text.toLowerCase().split(/\s+/).filter(Boolean)
  return maps.filter(m => {
    const title = m.title.toLowerCase()
    return words.every(w => title.includes(w))
  })
}

export function groupByPeriod(maps: MapEntry[]): { period: MapPeriod; maps: MapEntry[] }[] {
  return MAP_PERIODS.map(period => ({ period, maps: maps.filter(m => m.period === period) })).filter(g => g.maps.length > 0)
}

/** The address a map's picture is served at (see main/mapCatalog). */
export const mapUrl = (id: string) => `bible-map://${id}/`

export const toDisplayMap = (m: MapEntry, view: MapView): DisplayMap => ({
  id: m.id,
  title: m.title,
  credit: m.credit,
  width: m.width,
  height: m.height,
  view,
})
```

- [ ] **Step 5: Run the tests to see them pass**

Run: `npm test -- tests/shared/maps.test.ts` → PASS. Then `npm run typecheck` → no errors.

- [ ] **Step 6: Commit**

```bash
git add src/shared/maps.ts tests/shared/maps.test.ts tests/helpers/fakeMaps.ts
git commit -m "feat: map catalog rules: validation, chapter matching, filter, periods"
```

---

### Task 2: Map view math

**Files:**
- Create: `src/shared/mapView.ts`
- Test: `tests/shared/mapView.test.ts`

**Interfaces:**
- Consumes: `MapView` from `src/shared/maps.ts`.
- Produces: `Size`, `Point`, `Camera { scale; x; y }` (screen px per map px; map point at the box centre), `WHOLE_VIEW`, `MAX_SCALE` (4), `fitScale(map, box)`, `clampCamera(cam, map, box)`, `viewToCamera(view, map, box)`, `cameraToView(cam, map, box)`, `zoomAt(cam, factor, at, map, box)`, `panBy(cam, dx, dy, map, box)`, `cameraTransform(cam, box): string`, `normalizeMapView(raw): MapView | null`.

- [ ] **Step 1: Write the failing tests**

`tests/shared/mapView.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import {
  cameraToView,
  cameraTransform,
  clampCamera,
  MAX_SCALE,
  normalizeMapView,
  panBy,
  viewToCamera,
  WHOLE_VIEW,
  zoomAt,
} from '../../src/shared/mapView'

const MAP = { width: 1000, height: 500 }
const BOX = { width: 500, height: 500 }
const whole = () => viewToCamera(WHOLE_VIEW, MAP, BOX)

describe('viewToCamera and cameraToView', () => {
  it('fits the whole map, centred', () => {
    expect(whole()).toEqual({ scale: 0.5, x: 500, y: 250 })
  })

  it('round-trips a camera through a view', () => {
    const cam = { scale: 1.3, x: 420, y: 180 }
    const back = viewToCamera(cameraToView(cam, MAP, BOX), MAP, BOX)
    expect(back.scale).toBeCloseTo(1.3)
    expect(back.x).toBeCloseTo(420)
    expect(back.y).toBeCloseTo(180)
  })

  it('shows at least the viewed part on a screen of another shape, and more around it', () => {
    const view = { cx: 0.5, cy: 0.5, w: 0.5, h: 0.5 } // 500 x 250 map pixels
    const wide = { width: 1920, height: 1080 }
    const cam = viewToCamera(view, MAP, wide)
    expect(wide.width / cam.scale).toBeGreaterThanOrEqual(500 - 1e-9)
    expect(wide.height / cam.scale).toBeGreaterThanOrEqual(250 - 1e-9)
    expect(Math.min(wide.width / cam.scale - 500, wide.height / cam.scale - 250)).toBeCloseTo(0)
    expect(cam).toMatchObject({ x: 500, y: 250 })
  })
})

describe('zoomAt', () => {
  it('zooms toward the centre', () => {
    expect(zoomAt(whole(), 2, { x: 250, y: 250 }, MAP, BOX)).toEqual({ scale: 1, x: 500, y: 250 })
  })

  it('keeps the map point under the pointer where it is', () => {
    const cam = zoomAt(whole(), 2, { x: 100, y: 250 }, MAP, BOX)
    // Before: the pointer was over map x = 500 + (100 - 250) / 0.5 = 200.
    expect(cam.x + (100 - 250) / cam.scale).toBeCloseTo(200)
    expect(cam.scale).toBe(1)
  })

  it('stops at the whole map and at the closest zoom', () => {
    expect(zoomAt(whole(), 0.5, { x: 250, y: 250 }, MAP, BOX).scale).toBe(0.5)
    expect(zoomAt(whole(), 100, { x: 250, y: 250 }, MAP, BOX).scale).toBe(MAX_SCALE)
  })
})

describe('panBy and clampCamera', () => {
  it('moves the map with the pointer', () => {
    expect(panBy({ scale: 1, x: 500, y: 250 }, 50, -20, MAP, BOX)).toEqual({ scale: 1, x: 450, y: 270 })
  })

  it('cannot drag the map entirely out of view', () => {
    expect(panBy({ scale: 1, x: 500, y: 250 }, 5000, -5000, MAP, BOX)).toEqual({ scale: 1, x: 0, y: 500 })
  })

  it('allows the whole-map scale even when it is above the closest zoom', () => {
    expect(clampCamera({ scale: 1, x: 5, y: 5 }, { width: 10, height: 10 }, BOX)).toEqual({ scale: 50, x: 5, y: 5 })
  })
})

describe('cameraTransform', () => {
  it('places the map so the camera point is at the box centre', () => {
    expect(cameraTransform({ scale: 0.5, x: 500, y: 250 }, BOX)).toBe('translate(0px, 125px) scale(0.5)')
  })
})

describe('normalizeMapView', () => {
  it('accepts a view and refuses anything else', () => {
    expect(normalizeMapView({ cx: 0.2, cy: 0.8, w: 0.5, h: 2 })).toEqual({ cx: 0.2, cy: 0.8, w: 0.5, h: 2 })
    expect(normalizeMapView({ cx: 2, cy: 0.5, w: 1, h: 1 })).toBeNull()
    expect(normalizeMapView({ cx: 0.5, cy: 0.5, w: 0, h: 1 })).toBeNull()
    expect(normalizeMapView({ cx: 0.5, cy: 0.5, w: Number.NaN, h: 1 })).toBeNull()
    expect(normalizeMapView(null)).toBeNull()
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/shared/mapView.test.ts` → FAIL, module not found.

- [ ] **Step 3: Write `src/shared/mapView.ts`**

```ts
import type { MapView } from './maps'

export interface Size {
  width: number
  height: number
}

export interface Point {
  x: number
  y: number
}

/** How a map is drawn in a box: screen pixels per map pixel, and the map point at the box's centre. */
export interface Camera {
  scale: number
  x: number
  y: number
}

export const WHOLE_VIEW: MapView = { cx: 0.5, cy: 0.5, w: 1, h: 1 }

/** The closest zoom: one map pixel is this many screen pixels. */
export const MAX_SCALE = 4

export const fitScale = (map: Size, box: Size) => Math.min(box.width / map.width, box.height / map.height)

/** No smaller than the whole map, no closer than MAX_SCALE, and the centre stays on the map. */
export function clampCamera(cam: Camera, map: Size, box: Size): Camera {
  const min = fitScale(map, box)
  return {
    scale: Math.min(Math.max(cam.scale, min), Math.max(min, MAX_SCALE)),
    x: Math.min(Math.max(cam.x, 0), map.width),
    y: Math.min(Math.max(cam.y, 0), map.height),
  }
}

/** The camera that shows all of the viewed part, centred on it, as large as the box allows. */
export function viewToCamera(v: MapView, map: Size, box: Size): Camera {
  return {
    scale: Math.min(box.width / (v.w * map.width), box.height / (v.h * map.height)),
    x: v.cx * map.width,
    y: v.cy * map.height,
  }
}

export function cameraToView(cam: Camera, map: Size, box: Size): MapView {
  return {
    cx: cam.x / map.width,
    cy: cam.y / map.height,
    w: box.width / cam.scale / map.width,
    h: box.height / cam.scale / map.height,
  }
}

/** Zooms by `factor`, keeping the map point under `at` (box pixels) where it is. */
export function zoomAt(cam: Camera, factor: number, at: Point, map: Size, box: Size): Camera {
  const scale = clampCamera({ ...cam, scale: cam.scale * factor }, map, box).scale
  const dx = at.x - box.width / 2
  const dy = at.y - box.height / 2
  const px = cam.x + dx / cam.scale
  const py = cam.y + dy / cam.scale
  return clampCamera({ scale, x: px - dx / scale, y: py - dy / scale }, map, box)
}

/** Moves the map with the pointer by (dx, dy) screen pixels. */
export const panBy = (cam: Camera, dx: number, dy: number, map: Size, box: Size): Camera =>
  clampCamera({ ...cam, x: cam.x - dx / cam.scale, y: cam.y - dy / cam.scale }, map, box)

/** The CSS transform for a map picture at its natural size, placed at 0,0 with transform-origin 0 0. */
export const cameraTransform = (cam: Camera, box: Size) =>
  `translate(${box.width / 2 - cam.x * cam.scale}px, ${box.height / 2 - cam.y * cam.scale}px) scale(${cam.scale})`

const within = (v: unknown, lo: number, hi: number): v is number =>
  typeof v === 'number' && Number.isFinite(v) && v >= lo && v <= hi

/** A saved or received view, or null if it is not one. */
export function normalizeMapView(raw: unknown): MapView | null {
  if (typeof raw !== 'object' || raw === null) return null
  const { cx, cy, w, h } = raw as Record<string, unknown>
  return within(cx, 0, 1) && within(cy, 0, 1) && within(w, 1e-4, 100) && within(h, 1e-4, 100) ? { cx, cy, w, h } : null
}
```

- [ ] **Step 4: Run to see them pass**

Run: `npm test -- tests/shared/mapView.test.ts` → PASS. `npm run typecheck` → clean.

- [ ] **Step 5: Commit**

```bash
git add src/shared/mapView.ts tests/shared/mapView.test.ts
git commit -m "feat: map view math: zoom toward a point, drag, limits, fitting to a screen"
```

---

### Task 3: The map list, the import script and packaging

**Files:**
- Create: `data/maps/maps.json`, `data/lib/maps/sourceList.ts`, `data/import-maps.ts`, `scripts/check-maps.mjs`, `MAPS-LICENSE.txt`
- Generated and committed: `resources/maps/catalog.json`
- Modify: `package.json` (scripts, `build.extraResources`, devDependency `sharp`), `.gitignore`
- Test: `tests/data/mapsList.test.ts`

**Interfaces:**
- Consumes: `MAP_CREDIT`, `MAP_SOURCES`, `validMapEntry`, `validateCatalog`, `MapEntry`, `MapCatalog`, `ChapterTag`, `MapPeriod`, `MapSource` (Task 1); `BOOKS` from `src/shared/books.ts` (book `name` such as `'1 Kings'`, `'Acts'`).
- Produces: `resources/maps/catalog.json` (`{ version: 1, maps: MapEntry[] }`, in `maps.json` order) and `resources/maps/<id>.jpg`, read by Task 4.

This task downloads about 600 MB from Wikimedia Commons once (the originals are cached in `data/source/maps/`, which git ignores). It needs internet access.

- [ ] **Step 1: Write the map list**

`data/maps/maps.json`, exactly (one entry per line; `tags` are `[book name, first chapter, last chapter, weight]`):

```json
{
  "maps": [
    {"id": "biblica-holy-land", "file": "Biblica Open Bible Map 01 The Holy Land relief.png", "title": "The Holy Land (relief)", "source": "biblica", "period": "The Holy Land", "license": "CC BY-SA 4.0", "tags": []},
    {"id": "biblica-patriarchs", "file": "Biblica Open Bible Map 02 03 The World of the Patriarchs.png", "title": "The World of the Patriarchs", "source": "biblica", "period": "Patriarchs and Exodus", "license": "CC BY-SA 4.0", "tags": [["Genesis", 11, 50, 1]]},
    {"id": "biblica-exodus", "file": "Biblica Open Bible Map 04 The Exodus and Conquest of Canaan.png", "title": "The Exodus and Conquest of Canaan", "source": "biblica", "period": "Patriarchs and Exodus", "license": "CC BY-SA 4.0", "tags": [["Exodus", 12, 19, 1], ["Numbers", 10, 36, 1], ["Deuteronomy", 1, 3, 2], ["Joshua", 1, 12, 1]]},
    {"id": "biblica-tribes", "file": "Biblica Open Bible Map 05 The Twelve Tribes of Israel.png", "title": "The Twelve Tribes of Israel", "source": "biblica", "period": "Tribes and Judges", "license": "CC BY-SA 4.0", "tags": [["Joshua", 13, 21, 1], ["Judges", 1, 21, 2]]},
    {"id": "biblica-united-kingdom", "file": "Biblica Open Bible Map 06 The Kingdoms of Saul David and Solomon.png", "title": "The Kingdoms of Saul, David and Solomon", "source": "biblica", "period": "Kings and Prophets", "license": "CC BY-SA 4.0", "tags": [["1 Samuel", 9, 31, 1], ["2 Samuel", 1, 24, 1], ["1 Kings", 1, 11, 1], ["1 Chronicles", 10, 29, 2], ["2 Chronicles", 1, 9, 2]]},
    {"id": "biblica-divided-kingdom", "file": "Biblica Open Bible Map 07 The Kingdoms of Israel and Judah.png", "title": "The Kingdoms of Israel and Judah", "source": "biblica", "period": "Kings and Prophets", "license": "CC BY-SA 4.0", "tags": [["1 Kings", 12, 22, 1], ["2 Kings", 1, 17, 1], ["2 Chronicles", 10, 28, 2]]},
    {"id": "biblica-prophets", "file": "Biblica Open Bible Map 08 The Prophets of Judah and Israel.png", "title": "The Prophets of Judah and Israel", "source": "biblica", "period": "Kings and Prophets", "license": "CC BY-SA 4.0", "tags": [["Isaiah", 1, 39, 2], ["Hosea", 1, 14, 2], ["Amos", 1, 9, 2], ["Jonah", 1, 4, 2], ["Micah", 1, 7, 2]]},
    {"id": "biblica-assyria", "file": "Biblica Open Bible Map 09 The Assyrian Empire c700BC.png", "title": "The Assyrian Empire, about 700 BC", "source": "biblica", "period": "Empires and Exile", "license": "CC BY-SA 4.0", "tags": [["2 Kings", 15, 20, 1], ["Isaiah", 36, 37, 1], ["Nahum", 1, 3, 1], ["Jonah", 1, 4, 2]]},
    {"id": "biblica-babylon", "file": "Biblica Open Bible Map 10 The Babylonian Empire c600BC.png", "title": "The Babylonian Empire, about 600 BC", "source": "biblica", "period": "Empires and Exile", "license": "CC BY-SA 4.0", "tags": [["2 Kings", 24, 25, 1], ["2 Chronicles", 36, 36, 1], ["Jeremiah", 39, 52, 2], ["Daniel", 1, 5, 1]]},
    {"id": "biblica-persia", "file": "Biblica Open Bible Map 11 Persian Empire c450BC.png", "title": "The Persian Empire, about 450 BC", "source": "biblica", "period": "Empires and Exile", "license": "CC BY-SA 4.0", "tags": [["Ezra", 1, 10, 1], ["Nehemiah", 1, 13, 1], ["Esther", 1, 10, 1], ["Daniel", 6, 12, 2]]},
    {"id": "biblica-early-spread", "file": "Biblica Open Bible Map 15 The Early Spread of Christianity.png", "title": "The Early Spread of Christianity", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 2, 2, 2], ["Acts", 8, 12, 2]]},
    {"id": "biblica-paul-missionary-journeys", "file": "Biblica Open Bible Map 16 17 Paul missionary journeys map.png", "title": "Paul's Missionary Journeys", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 13, 28, 2]]},
    {"id": "biblica-roman-church", "file": "Biblica Open Bible Map 18 The Roman Empire and the Early Church.png", "title": "The Roman Empire and the Early Church", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 27, 28, 2]]},
    {"id": "biblica-roman-empire", "file": "Biblica Open Bible Map COLOR 1 Roman Empire.png", "title": "The Roman Empire", "source": "biblica", "period": "Life of Jesus", "license": "CC BY-SA 4.0", "tags": [["Luke", 2, 3, 2]]},
    {"id": "biblica-christianity-east", "file": "Biblica Open Bible Map COLOR 16 Early Christianity East.png", "title": "Early Christianity in the East", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 2, 2, 2], ["Acts", 8, 11, 2]]},
    {"id": "biblica-christianity-west", "file": "Biblica Open Bible Map COLOR 17 Early Christianity West.png", "title": "Early Christianity in the West", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Romans", 1, 1, 2]]},
    {"id": "biblica-pauls-journeys", "file": "Biblica Open Bible Map COLOR 18 Paul's Journeys.png", "title": "Paul's Journeys", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 13, 28, 2]]},
    {"id": "biblica-antioch", "file": "Biblica Open Bible Map COLOR 19 Antioch.png", "title": "Antioch", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 11, 11, 2], ["Acts", 13, 15, 2], ["Galatians", 2, 2, 2]]},
    {"id": "biblica-athens", "file": "Biblica Open Bible Map COLOR 20 Athens.png", "title": "Athens", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 17, 17, 1]]},
    {"id": "biblica-corinth", "file": "Biblica Open Bible Map COLOR 21 Corinth.png", "title": "Corinth", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 18, 18, 1], ["1 Corinthians", 1, 16, 2], ["2 Corinthians", 1, 13, 2]]},
    {"id": "biblica-ephesus", "file": "Biblica Open Bible Map COLOR 22 Ephesus.png", "title": "Ephesus", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 19, 19, 1], ["Ephesians", 1, 6, 2], ["Revelation", 2, 2, 2]]},
    {"id": "biblica-caesarea", "file": "Biblica Open Bible Map COLOR 23 Caesarea.png", "title": "Caesarea", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 10, 10, 2], ["Acts", 23, 26, 1]]},
    {"id": "biblica-rome", "file": "Biblica Open Bible Map COLOR 24 Rome.png", "title": "Rome", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 28, 28, 2], ["Romans", 1, 16, 2]]},
    {"id": "biblica-acts-2", "file": "Biblica Open Bible Map COLOR 25 Acts 2.png", "title": "Acts 2", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 2, 2, 1]]},
    {"id": "biblica-acts-6", "file": "Biblica Open Bible Map COLOR 26 Acts 6.png", "title": "Acts 6", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 6, 7, 1]]},
    {"id": "biblica-acts-8", "file": "Biblica Open Bible Map COLOR 28 Acts 8.png", "title": "Acts 8", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 8, 8, 1]]},
    {"id": "biblica-acts-9", "file": "Biblica Open Bible Map COLOR 29 Acts 9.png", "title": "Acts 9", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 9, 9, 1]]},
    {"id": "biblica-acts-9-11", "file": "Biblica Open Bible Map COLOR 30a Acts 9-11.png", "title": "Acts 9–11", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 9, 11, 1]]},
    {"id": "biblica-acts-11", "file": "Biblica Open Bible Map COLOR 30b Acts 11.png", "title": "Acts 11", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 11, 11, 1]]},
    {"id": "biblica-acts-12", "file": "Biblica Open Bible Map COLOR 31 Acts 12.png", "title": "Acts 12", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 12, 12, 1]]},
    {"id": "biblica-acts-13", "file": "Biblica Open Bible Map COLOR 32 Acts 13.png", "title": "Acts 13", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 13, 13, 1]]},
    {"id": "biblica-acts-14", "file": "Biblica Open Bible Map COLOR 33 Acts 14.png", "title": "Acts 14", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 14, 14, 1]]},
    {"id": "biblica-acts-15", "file": "Biblica Open Bible Map COLOR 34 Acts 15.png", "title": "Acts 15", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 15, 15, 1]]},
    {"id": "biblica-acts-16", "file": "Biblica Open Bible Map COLOR 35 Acts 16AM.png", "title": "Acts 16", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 16, 16, 1]]},
    {"id": "biblica-acts-16-18", "file": "Biblica Open Bible Map COLOR 36 Acts 16-18.png", "title": "Acts 16–18", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 16, 18, 1]]},
    {"id": "biblica-acts-18", "file": "Biblica Open Bible Map COLOR 37 Acts 18.png", "title": "Acts 18", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 18, 18, 1]]},
    {"id": "biblica-acts-19-20", "file": "Biblica Open Bible Map COLOR 38 Acts 19-20.png", "title": "Acts 19–20", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 19, 20, 1]]},
    {"id": "biblica-acts-21", "file": "Biblica Open Bible Map COLOR 39 Acts 21.png", "title": "Acts 21", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 21, 21, 1]]},
    {"id": "biblica-acts-23", "file": "Biblica Open Bible Map COLOR 40 Acts 23.png", "title": "Acts 23", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 23, 23, 1]]},
    {"id": "biblica-acts-27", "file": "Biblica Open Bible Map COLOR 41 Acts 27.png", "title": "Acts 27", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 27, 27, 1]]},
    {"id": "biblica-acts-28", "file": "Biblica Open Bible Map COLOR 42 Acts 28.png", "title": "Acts 28", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Acts", 28, 28, 1]]},
    {"id": "biblica-letters", "file": "Biblica Open Bible Map COLOR 43 Epistles Overview.png", "title": "The Letters: overview", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Romans", 1, 16, 2], ["1 Corinthians", 1, 16, 2], ["2 Corinthians", 1, 13, 2], ["Galatians", 1, 6, 2], ["Ephesians", 1, 6, 2], ["Philippians", 1, 4, 2], ["Colossians", 1, 4, 2], ["1 Thessalonians", 1, 5, 2], ["2 Thessalonians", 1, 3, 2], ["1 Timothy", 1, 6, 2], ["2 Timothy", 1, 4, 2], ["Titus", 1, 3, 2], ["Philemon", 1, 1, 2], ["Hebrews", 1, 13, 2], ["James", 1, 5, 2], ["1 Peter", 1, 5, 2], ["2 Peter", 1, 3, 2]]},
    {"id": "biblica-romans", "file": "Biblica Open Bible Map COLOR 44 Romans.png", "title": "Romans", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Romans", 1, 16, 1]]},
    {"id": "biblica-corinthians", "file": "Biblica Open Bible Map COLOR 45 Corinthians.png", "title": "Corinthians", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["1 Corinthians", 1, 16, 1], ["2 Corinthians", 1, 13, 1]]},
    {"id": "biblica-galatians", "file": "Biblica Open Bible Map COLOR 46 Galatians.png", "title": "Galatians", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Galatians", 1, 6, 1]]},
    {"id": "biblica-philippians", "file": "Biblica Open Bible Map COLOR 47 Philippians.png", "title": "Philippians", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Philippians", 1, 4, 1]]},
    {"id": "biblica-colossians", "file": "Biblica Open Bible Map COLOR 48 Colossians.png", "title": "Colossians", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Colossians", 1, 4, 1], ["Philemon", 1, 1, 1]]},
    {"id": "biblica-thessalonians", "file": "Biblica Open Bible Map COLOR 49 Thessalonians.png", "title": "Thessalonians", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["1 Thessalonians", 1, 5, 1], ["2 Thessalonians", 1, 3, 1]]},
    {"id": "biblica-timothy", "file": "Biblica Open Bible Map COLOR 50 Timothy.png", "title": "Timothy", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["1 Timothy", 1, 6, 1], ["2 Timothy", 1, 4, 1]]},
    {"id": "biblica-titus", "file": "Biblica Open Bible Map COLOR 51 Titus.png", "title": "Titus", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Titus", 1, 3, 1]]},
    {"id": "biblica-peter", "file": "Biblica Open Bible Map COLOR 52 Peter.png", "title": "Peter", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["1 Peter", 1, 5, 1], ["2 Peter", 1, 3, 1]]},
    {"id": "biblica-revelation", "file": "Biblica Open Bible Map COLOR 53 Revelation.png", "title": "Revelation", "source": "biblica", "period": "Acts and the Letters", "license": "CC BY-SA 4.0", "tags": [["Revelation", 1, 3, 1], ["Revelation", 4, 22, 2]]},
    {"id": "smith-before-israel", "file": "Palestine before the coming of Israel (Smith, 1915).jpg", "title": "Palestine before the coming of Israel", "source": "smith1915", "period": "Patriarchs and Exodus", "license": "Public domain", "tags": [["Genesis", 12, 50, 2]]},
    {"id": "smith-judges", "file": "Palestine in the period of Israel's settlement and of the Judges (Smith, 1915).jpg", "title": "Israel's settlement and the Judges", "source": "smith1915", "period": "Tribes and Judges", "license": "Public domain", "tags": [["Joshua", 13, 24, 2], ["Judges", 1, 21, 1], ["Ruth", 1, 4, 2]]},
    {"id": "smith-saul", "file": "Palestine 1020BC Smith 1915.jpg", "title": "Palestine in the time of Saul", "source": "smith1915", "period": "Kings and Prophets", "license": "Public domain", "tags": [["1 Samuel", 9, 31, 1]]},
    {"id": "smith-david-solomon", "file": "Palestine under David and Solomon (Smith, 1915).jpg", "title": "Palestine under David and Solomon", "source": "smith1915", "period": "Kings and Prophets", "license": "Public domain", "tags": [["2 Samuel", 1, 24, 1], ["1 Kings", 1, 11, 1], ["1 Chronicles", 11, 29, 2]]},
    {"id": "smith-elijah-elisha", "file": "Palestine in the times of Elijah and Elisha (Smith, 1915).jpg", "title": "Palestine in the times of Elijah and Elisha", "source": "smith1915", "period": "Kings and Prophets", "license": "Public domain", "tags": [["1 Kings", 17, 22, 1], ["2 Kings", 1, 13, 1]]},
    {"id": "smith-to-exile", "file": "Palestine from 720 BC to the exile of Judah (Smith, 1915).jpg", "title": "Palestine from 720 BC to the exile of Judah", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": [["2 Kings", 18, 25, 1], ["2 Chronicles", 29, 36, 2]]},
    {"id": "smith-persians", "file": "Palestine under the Persians Smith 1915.jpg", "title": "Palestine under the Persians", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": [["Ezra", 1, 10, 2], ["Nehemiah", 1, 13, 1]]},
    {"id": "smith-maccabees", "file": "Palestine under the Maccabees Smith 1915.jpg", "title": "Palestine under the Maccabees", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": []},
    {"id": "smith-jannaeus", "file": "Palestine in time of Alexander Jannaeus and Queen Alexandra (Smith, 1915).jpg", "title": "Palestine under Alexander Jannaeus and Queen Alexandra", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": []},
    {"id": "smith-pompey", "file": "Palestine after Pompey's rearrangement (Smith, 1915).jpg", "title": "Palestine after Pompey's rearrangement", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": []},
    {"id": "smith-antony", "file": "Palestine under Mark Antony (Smith, 1915).jpg", "title": "Palestine under Mark Antony", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": []},
    {"id": "smith-herod", "file": "Palestine under Herod the Great (Smith, 1915).jpg", "title": "Palestine under Herod the Great", "source": "smith1915", "period": "Life of Jesus", "license": "Public domain", "tags": [["Matthew", 2, 2, 1], ["Luke", 1, 1, 2]]},
    {"id": "smith-time-of-christ", "file": "Palestine under Herod's will and in the time of Christ (Smith, 1915).jpg", "title": "Palestine in the time of Christ", "source": "smith1915", "period": "Life of Jesus", "license": "Public domain", "tags": [["Matthew", 1, 28, 1], ["Mark", 1, 16, 1], ["Luke", 1, 24, 1], ["John", 1, 21, 1]]},
    {"id": "smith-procurators", "file": "Palestine under Roman Procurators (Smith, 1915).jpg", "title": "Palestine under the Roman procurators", "source": "smith1915", "period": "Life of Jesus", "license": "Public domain", "tags": [["Luke", 3, 3, 2], ["Acts", 1, 12, 2]]},
    {"id": "smith-agrippa-1", "file": "Palestine in the time of Agrippa I (Smith, 1915).jpg", "title": "Palestine in the time of Agrippa I", "source": "smith1915", "period": "Acts and the Letters", "license": "Public domain", "tags": [["Acts", 12, 12, 2]]},
    {"id": "smith-agrippa-2", "file": "Palestine in the time of Agrippa II (Smith, 1915).jpg", "title": "Palestine in the time of Agrippa II", "source": "smith1915", "period": "Acts and the Letters", "license": "Public domain", "tags": [["Acts", 25, 26, 2]]},
    {"id": "smith-paul", "file": "St. Paul's Travels (Smith, 1915).jpg", "title": "St. Paul's travels", "source": "smith1915", "period": "Acts and the Letters", "license": "Public domain", "tags": [["Acts", 13, 28, 2]]},
    {"id": "smith-seven-churches", "file": "Asia Minor showing positions of the Seven Churches (Smith, 1915).jpg", "title": "Asia Minor and the seven churches", "source": "smith1915", "period": "Acts and the Letters", "license": "Public domain", "tags": [["Revelation", 1, 3, 1]]},
    {"id": "smith-expansion", "file": "Expansion of Christianity (Smith, 1915).jpg", "title": "The expansion of Christianity", "source": "smith1915", "period": "Acts and the Letters", "license": "Public domain", "tags": []},
    {"id": "smith-western-asia", "file": "Western Asia 4th-2nd centuries Smith 1915.jpg", "title": "Western Asia, 4th to 2nd centuries BC", "source": "smith1915", "period": "Empires and Exile", "license": "Public domain", "tags": [["Daniel", 8, 8, 2], ["Daniel", 11, 11, 2]]},
    {"id": "smith-eusebius", "file": "Palestine according to Eusbius and Jerome - Smith 1915.jpg", "title": "Palestine in the 4th century (Eusebius and Jerome)", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-roads", "file": "John Bartholomew & Co., Palestine - Orographical General map showing roads & communications (FL46962154 3907122).jpg", "title": "Palestine: hills and roads", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-phoenicia", "file": "John Bartholomew & Co., Section I - Phoenicia & Lebanon (FL46962151 3907192).jpg", "title": "Phoenicia and Lebanon", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-galilee", "file": "John Bartholomew & Co., Section III - Galilee (FL46962157 3907197).jpg", "title": "Galilee", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-samaria-judaea", "file": "John Bartholomew & Co., Section V - Samaria & Judaea (FL46962162 3907200).jpg", "title": "Samaria and Judaea", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-gilead-ammon", "file": "John Bartholomew & Co., Section VI - Gilad & Ammon (FL46962175 3907203).jpg", "title": "Gilead and Ammon", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-negeb", "file": "John Bartholomew & Co., Section VII - Beersheba and the Negeb (FL46962178 3907204).jpg", "title": "Beersheba and the Negeb", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-moab", "file": "John Bartholomew & Co., Section VIII - Moab & Dead Sea (FL46962189 3907205).jpg", "title": "Moab and the Dead Sea", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": []},
    {"id": "smith-jerusalem", "file": "John Bartholomew & Co., Jerusalem at different periods (FL46962213 3908149).jpg", "title": "Jerusalem at different periods", "source": "smith1915", "period": "The Holy Land", "license": "Public domain", "tags": [["2 Samuel", 5, 5, 2], ["Nehemiah", 2, 3, 2]]}
  ]
}
```

- [ ] **Step 2: Write the failing tests**

`tests/data/mapsList.test.ts`:

```ts
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { checkSourceList, jpegSize, toEntry, type SourceMap } from '../../data/lib/maps/sourceList'
import { MAP_PERIODS, validateCatalog } from '../../src/shared/maps'

const LIST: SourceMap[] = JSON.parse(readFileSync(join(process.cwd(), 'data', 'maps', 'maps.json'), 'utf8')).maps
const DIR = join(process.cwd(), 'resources', 'maps')
const CATALOG = join(DIR, 'catalog.json')

describe('data/maps/maps.json', () => {
  it('lists 52 Biblica maps and 29 Smith maps with nothing wrong', () => {
    expect(checkSourceList(LIST)).toEqual([])
    expect(LIST.filter(m => m.source === 'biblica')).toHaveLength(52)
    expect(LIST.filter(m => m.source === 'smith1915')).toHaveLength(29)
  })

  it('has maps in every period', () => {
    for (const period of MAP_PERIODS) expect(LIST.some(m => m.period === period)).toBe(true)
  })

  it('reports what is wrong', () => {
    const bad: SourceMap = { ...LIST[0], license: 'CC BY 4.0', tags: [['Nowhere', 1, 1, 1]] }
    expect(checkSourceList([LIST[1], bad, { ...LIST[1], file: 'other.png' }])).toEqual([
      `${bad.id}: the license should be CC BY-SA 4.0`,
      `${bad.id}: bad title, period or chapter tags`,
      `${LIST[1].id}: the id is used twice`,
    ])
  })
})

describe.skipIf(!existsSync(CATALOG))('resources/maps/catalog.json', () => {
  const raw = JSON.parse(readFileSync(CATALOG, 'utf8'))
  const maps = validateCatalog(raw)

  it('is the list, entry for entry, with the pictures\u2019 sizes', () => {
    expect(maps).toHaveLength(raw.maps.length)
    expect(maps.map(m => m.id)).toEqual(LIST.map(m => m.id))
    for (const [i, m] of maps.entries()) expect(m).toEqual(toEntry(LIST[i], m))
  })

  const pictures = maps.filter(m => existsSync(join(DIR, `${m.id}.jpg`)))
  it.skipIf(pictures.length === 0)('has every picture, at its stated size and at most 3000 pixels', () => {
    expect(pictures).toHaveLength(maps.length)
    for (const m of maps) {
      const size = jpegSize(readFileSync(join(DIR, `${m.id}.jpg`)))
      expect([m.id, size]).toEqual([m.id, { width: m.width, height: m.height }])
      expect(Math.max(m.width, m.height)).toBeLessThanOrEqual(3000)
    }
  })
})
```

- [ ] **Step 3: Run to see them fail**

Run: `npm test -- tests/data/mapsList.test.ts` → FAIL, `data/lib/maps/sourceList` not found.

- [ ] **Step 4: Write `data/lib/maps/sourceList.ts`**

```ts
import { BOOKS } from '../../../src/shared/books'
import { MAP_CREDIT, validMapEntry, type ChapterTag, type MapEntry, type MapPeriod, type MapSource } from '../../../src/shared/maps'

export type SourceTag = [book: string, from: number, to: number, weight: 1 | 2]

/** One map in data/maps/maps.json. */
export interface SourceMap {
  id: string
  /** The file's name on Wikimedia Commons, without "File:". */
  file: string
  title: string
  source: MapSource
  period: MapPeriod
  /** The license Commons states for the file; import-maps stops if it differs. */
  license: string
  tags: SourceTag[]
}

export const EXPECTED_LICENSE: Record<MapSource, string> = { biblica: 'CC BY-SA 4.0', smith1915: 'Public domain' }

function toTag([book, from, to, weight]: SourceTag): ChapterTag | null {
  const found = BOOKS.find(b => b.name === book)
  return found ? { bookId: found.id, from, to, weight } : null
}

/** The catalog entry for a map, given its shipped picture's size; null if anything in it is wrong. */
export function toEntry(src: SourceMap, size: { width: number; height: number }): MapEntry | null {
  const tags = src.tags.map(toTag)
  if (tags.some(t => t === null)) return null
  return validMapEntry({
    id: src.id,
    title: src.title,
    source: src.source,
    period: src.period,
    credit: MAP_CREDIT[src.source],
    width: size.width,
    height: size.height,
    chapters: tags,
  })
}

/** Everything wrong with the hand-written list, one message each; [] when it is fine. */
export function checkSourceList(list: SourceMap[]): string[] {
  const problems: string[] = []
  const ids = new Set<string>()
  const files = new Set<string>()
  for (const m of list) {
    if (m.license !== EXPECTED_LICENSE[m.source]) problems.push(`${m.id}: the license should be ${EXPECTED_LICENSE[m.source]}`)
    if (!toEntry(m, { width: 1, height: 1 })) problems.push(`${m.id}: bad title, period or chapter tags`)
    if (ids.has(m.id)) problems.push(`${m.id}: the id is used twice`)
    if (files.has(m.file)) problems.push(`${m.id}: the file is used twice`)
    ids.add(m.id)
    files.add(m.file)
  }
  return problems
}

/** Width and height from a baseline or progressive JPEG's frame header, or null if it is not a JPEG. */
export function jpegSize(buf: Buffer): { width: number; height: number } | null {
  if (buf[0] !== 0xff || buf[1] !== 0xd8) return null
  let i = 2
  while (i + 9 < buf.length) {
    if (buf[i] !== 0xff) return null
    const marker = buf[i + 1]
    const isFrame = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc
    if (isFrame) return { height: buf.readUInt16BE(i + 5), width: buf.readUInt16BE(i + 7) }
    i += 2 + buf.readUInt16BE(i + 2)
  }
  return null
}
```

- [ ] **Step 5: Run the list tests to see them pass**

Run: `npm test -- tests/data/mapsList.test.ts`
Expected: the three `maps.json` tests PASS; the catalog tests are skipped (no catalog yet). If `checkSourceList` reports a tag, the book name in `maps.json` does not match `BOOKS` (`src/shared/books.ts`): fix the name in `maps.json`, never the tag's meaning.

- [ ] **Step 6: Add sharp, the scripts and the ignore rule**

Run: `npm install --save-dev sharp`. Then check it loads: `node -e "require('sharp')"` must print nothing. If npm reports that sharp's install script was blocked by `allowScripts`, add `"sharp@<the installed version>": true` to `allowScripts` in `package.json` and run `npm install` again.

In `package.json` `scripts`, add after `import-strongs`:

```json
    "import-maps": "esbuild data/import-maps.ts --bundle --platform=node --format=cjs --external:sharp --outfile=out/import-maps.cjs && node out/import-maps.cjs",
    "check-maps": "node scripts/check-maps.mjs",
```

and change `dist` to:

```json
    "dist": "node scripts/check-maps.mjs && npm version patch --no-git-tag-version && npm run build && electron-builder --win"
```

In `package.json` `build.extraResources`, add after the `LICENSE.txt` entry:

```json
      {
        "from": "MAPS-LICENSE.txt",
        "to": "MAPS-LICENSE.txt"
      },
      {
        "from": "resources/maps",
        "to": "maps",
        "filter": ["catalog.json", "*.jpg"]
      }
```

Append to `.gitignore`:

```
resources/maps/*.jpg
```

(`data/source/` is already ignored, which covers the downloaded originals.)

- [ ] **Step 7: Write `data/import-maps.ts`**

```ts
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import sharp from 'sharp'
import type { MapCatalog, MapEntry } from '../src/shared/maps'
import { checkSourceList, toEntry, type SourceMap } from './lib/maps/sourceList'

const ROOT = process.cwd()
const LIST = join(ROOT, 'data', 'maps', 'maps.json')
const CACHE = join(ROOT, 'data', 'source', 'maps')
const OUT = join(ROOT, 'resources', 'maps')
const API = 'https://commons.wikimedia.org/w/api.php'
// Wikimedia asks scripts to name themselves. No personal or project details are sent.
const HEADERS = { 'User-Agent': 'map-import-script/1.0' }
const MAX_SIDE = 3000

interface LicenseReply {
  query?: { pages?: Record<string, { imageinfo?: { extmetadata?: { LicenseShortName?: { value?: string } } }[] }> }
}

/** The license Commons states for a file, e.g. "CC BY-SA 4.0" or "Public domain". */
async function commonsLicense(file: string): Promise<string | null> {
  const query = new URLSearchParams({
    action: 'query',
    titles: `File:${file}`,
    prop: 'imageinfo',
    iiprop: 'extmetadata',
    iiextmetadatafilter: 'LicenseShortName',
    format: 'json',
  })
  const res = await fetch(`${API}?${query}`, { headers: HEADERS })
  if (!res.ok) throw new Error(`Commons API: HTTP ${res.status}`)
  const pages = Object.values(((await res.json()) as LicenseReply).query?.pages ?? {})
  return pages[0]?.imageinfo?.[0]?.extmetadata?.LicenseShortName?.value ?? null
}

/** The original file, downloaded once and kept in data/source/maps. */
async function original(m: SourceMap): Promise<Buffer> {
  const path = join(CACHE, `${m.id}${m.file.slice(m.file.lastIndexOf('.'))}`)
  if (existsSync(path)) return readFileSync(path)
  const res = await fetch(`https://commons.wikimedia.org/wiki/Special:FilePath/${encodeURIComponent(m.file)}`, { headers: HEADERS })
  if (!res.ok) throw new Error(`${m.id}: download failed, HTTP ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  writeFileSync(path, buf)
  return buf
}

async function main(): Promise<void> {
  const list = (JSON.parse(readFileSync(LIST, 'utf8')) as { maps: SourceMap[] }).maps
  const problems = checkSourceList(list)
  if (problems.length > 0) throw new Error(`data/maps/maps.json:\n${problems.join('\n')}`)
  mkdirSync(CACHE, { recursive: true })
  mkdirSync(OUT, { recursive: true })
  const maps: MapEntry[] = []
  for (const m of list) {
    const license = await commonsLicense(m.file)
    if (license !== m.license) throw new Error(`${m.id}: Commons gives the license as "${license}", not "${m.license}". Stopped.`)
    const info = await sharp(await original(m))
      .resize({ width: MAX_SIDE, height: MAX_SIDE, fit: 'inside', withoutEnlargement: true })
      .flatten({ background: '#ffffff' })
      .jpeg({ quality: 85, mozjpeg: true })
      .toFile(join(OUT, `${m.id}.jpg`))
    const entry = toEntry(m, { width: info.width, height: info.height })
    if (!entry) throw new Error(`${m.id}: could not make a catalog entry`)
    maps.push(entry)
    console.log(`${m.id}: ${info.width} x ${info.height}, ${(info.size / 1e6).toFixed(1)} MB`)
  }
  const catalog: MapCatalog = { version: 1, maps }
  writeFileSync(join(OUT, 'catalog.json'), `${JSON.stringify(catalog, null, 2)}\n`)
  console.log(`Wrote ${maps.length} maps to ${OUT}`)
}

main().catch(e => {
  console.error((e as Error).message)
  process.exit(1)
})
```

- [ ] **Step 8: Write `scripts/check-maps.mjs`**

```js
// Run before building an installer: every map in the catalog must have its picture.
import { existsSync, readFileSync } from 'node:fs'

const dir = 'resources/maps'
let catalog
try {
  catalog = JSON.parse(readFileSync(`${dir}/catalog.json`, 'utf8'))
} catch {
  console.error(`No map catalog at ${dir}/catalog.json. Run: npm run import-maps`)
  process.exit(1)
}
const missing = catalog.maps.filter(m => !existsSync(`${dir}/${m.id}.jpg`)).map(m => m.id)
if (missing.length > 0) {
  console.error(`Map pictures missing (run: npm run import-maps): ${missing.join(', ')}`)
  process.exit(1)
}
console.log(`All ${catalog.maps.length} map pictures are present.`)
```

- [ ] **Step 9: Write `MAPS-LICENSE.txt`**

```
Maps in Bible Display

Bible Display includes maps from two sources. They are not covered by
LICENSE.txt; the rest of Bible Display is.

1. Biblica Open Bible Maps

   Copyright (c) 2019 Biblica, Inc.
   Licensed under the Creative Commons Attribution-ShareAlike 4.0
   International License (CC BY-SA 4.0):
   https://creativecommons.org/licenses/by-sa/4.0/

   The original work by Biblica, Inc. is available for free at
   www.biblica.com and open.bible.

   Changes: each map was reduced in size (its longer side to at most
   3000 pixels) and saved as a JPEG picture. Nothing else was changed.
   These copies are shared under the same license.

2. G. A. Smith and J. G. Bartholomew, Atlas of the Historical Geography
   of the Holy Land (1915)

   These maps are in the public domain. They were reduced in size and
   saved as JPEG pictures.

All the maps were taken from Wikimedia Commons (commons.wikimedia.org).
```

- [ ] **Step 10: Run the import**

Run: `npm run import-maps` (allow 30 minutes; it prints one line per map).
Expected: 81 lines and `Wrote 81 maps to ...resources\maps`. If it stops on a license, do not change `maps.json` to match: report the message (a map whose license is not the expected one must not be shipped).

Then: `npm run check-maps` → `All 81 map pictures are present.`, and `du -sh resources/maps` → about 100–150 MB.

- [ ] **Step 11: Run the tests to see them all pass**

Run: `npm test -- tests/data/mapsList.test.ts` → all 5 tests PASS (none skipped). Then `npm test` and `npm run typecheck` → all pass.

- [ ] **Step 12: Commit (the catalog, never the pictures)**

```bash
git add data/maps/maps.json data/lib/maps/sourceList.ts data/import-maps.ts scripts/check-maps.mjs MAPS-LICENSE.txt resources/maps/catalog.json tests/data/mapsList.test.ts package.json package-lock.json .gitignore
git status --short   # must show no resources/maps/*.jpg
git commit -m "feat: list, license-check, shrink and package 81 Bible maps"
```

---

### Task 4: Serving maps in the app

**Files:**
- Create: `src/main/mapCatalog.ts`
- Modify: `src/main/index.ts`, `src/main/ipc.ts`, `src/shared/ipc.ts`, `src/shared/api.ts`, `src/preload/index.ts`, `src/renderer/index.html`, `tests/helpers/fakeControlApi.ts`
- Test: `tests/main/mapCatalog.test.ts`

**Interfaces:**
- Consumes: `validateCatalog`, `MapEntry` (Task 1); `resources/maps/` (Task 3).
- Produces: `ControlApi.getMapCatalog(): Promise<MapEntry[]>` (IPC channel `IPC.getMapCatalog = 'maps:catalog'`); pictures at `bible-map://<id>/`; in tests `fakeControlApi` has `getMapCatalog` returning `[]` by default.

- [ ] **Step 1: Write the failing tests**

`tests/main/mapCatalog.test.ts`:

```ts
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it, vi } from 'vitest'
import { loadMapCatalog, mapIdFromUrl, mapPicturePath } from '../../src/main/mapCatalog'
import { ACTS_13, SAMPLE_MAPS } from '../helpers/fakeMaps'

const dirWith = (catalog: string | null) => {
  const dir = mkdtempSync(join(tmpdir(), 'maps-'))
  if (catalog !== null) writeFileSync(join(dir, 'catalog.json'), catalog)
  return dir
}

describe('loadMapCatalog', () => {
  it('reads the maps', () => {
    expect(loadMapCatalog(dirWith(JSON.stringify({ version: 1, maps: SAMPLE_MAPS })))).toEqual(SAMPLE_MAPS)
  })

  it('has no maps when the catalog is missing or unreadable', () => {
    const quiet = vi.spyOn(console, 'error').mockImplementation(() => {})
    expect(loadMapCatalog(dirWith(null))).toEqual([])
    expect(loadMapCatalog(dirWith('{ not json'))).toEqual([])
    quiet.mockRestore()
  })
})

describe('mapPicturePath and mapIdFromUrl', () => {
  it('gives the picture of a map in the catalog', () => {
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, ACTS_13.id)).toBe(join('C:/maps', 'biblica-acts-13.jpg'))
  })

  it('gives nothing for anything else, so no other file can be asked for', () => {
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, 'catalog')).toBeNull()
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, '..')).toBeNull()
    expect(mapPicturePath('C:/maps', SAMPLE_MAPS, '')).toBeNull()
  })

  it('reads the id from the address', () => {
    expect(mapIdFromUrl('bible-map://biblica-acts-13/')).toBe('biblica-acts-13')
    expect(mapIdFromUrl('not a url')).toBe('')
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/main/mapCatalog.test.ts` → FAIL, module not found.

- [ ] **Step 3: Write `src/main/mapCatalog.ts`**

```ts
import { readFileSync } from 'node:fs'
import { join } from 'node:path'
import { validateCatalog, type MapEntry } from '../shared/maps'

/** Reads the map catalog. Missing or unreadable means no maps, and the Maps section is not shown. */
export function loadMapCatalog(dir: string): MapEntry[] {
  try {
    return validateCatalog(JSON.parse(readFileSync(join(dir, 'catalog.json'), 'utf8')))
  } catch (e) {
    console.error('The map catalog could not be read:', (e as Error).message)
    return []
  }
}

/** The picture of a map in the catalog; null for anything else, so no other file can be asked for. */
export function mapPicturePath(dir: string, maps: MapEntry[], id: string): string | null {
  return maps.some(m => m.id === id) ? join(dir, `${id}.jpg`) : null
}

/** The map id in a bible-map://<id>/ address, or '' if it is not one. */
export function mapIdFromUrl(url: string): string {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}
```

- [ ] **Step 4: Run to see them pass**

Run: `npm test -- tests/main/mapCatalog.test.ts` → PASS.

- [ ] **Step 5: Add the IPC channel, the API method and the fake**

`src/shared/ipc.ts`: add `getMapCatalog: 'maps:catalog',` after `setStudyPrefs`.

`src/shared/api.ts`: add `import type { MapEntry } from './maps'` and, in `ControlApi` after `setStudyPrefs`:

```ts
  /** The bundled maps; [] when there are none. */
  getMapCatalog(): Promise<MapEntry[]>
```

`src/preload/index.ts`: add after `setStudyPrefs`:

```ts
    getMapCatalog: () => ipcRenderer.invoke(IPC.getMapCatalog),
```

`tests/helpers/fakeControlApi.ts`: add `import type { MapEntry } from '../../src/shared/maps'` and, after `setStudyPrefs`:

```ts
    getMapCatalog: vi.fn(async (): Promise<MapEntry[]> => []),
```

`src/main/ipc.ts`: add `import type { MapEntry } from '../shared/maps'`; add `maps: MapEntry[]` to `MainContext` (after `exports: ExportJobs`); and after the `setStudyPrefs` handler:

```ts
  ipcMain.handle(IPC.getMapCatalog, () => ctx.maps)
```

- [ ] **Step 6: Serve the pictures in `src/main/index.ts`**

Change the electron import to `import { app, dialog, Menu, net, protocol, screen, type BrowserWindow } from 'electron'`, and add:

```ts
import { pathToFileURL } from 'node:url'
import { loadMapCatalog, mapIdFromUrl, mapPicturePath } from './mapCatalog'
```

After `bibleDbPath()` add:

```ts
function mapsDir(): string {
  return app.isPackaged ? join(process.resourcesPath, 'maps') : join(app.getAppPath(), 'resources', 'maps')
}

// Map pictures are served as bible-map://<id>/. The scheme must be registered before the app is ready.
protocol.registerSchemesAsPrivileged([{ scheme: 'bible-map', privileges: { standard: true, secure: true, supportFetchAPI: true } }])
```

Inside `app.whenReady().then(...)`, after `saveWindowBounds = ...`:

```ts
    const maps = loadMapCatalog(mapsDir())
    protocol.handle('bible-map', request => {
      const file = mapPicturePath(mapsDir(), maps, mapIdFromUrl(request.url))
      return file ? net.fetch(pathToFileURL(file).toString()) : new Response('Not found', { status: 404 })
    })
```

and pass `maps,` in the `registerIpc({ ... })` object after `exports,`.

`src/renderer/index.html`: change the policy's `img-src 'self' data:` to `img-src 'self' data: bible-map:`.

- [ ] **Step 7: Check everything still passes**

Run: `npm test` and `npm run typecheck` → all pass. Run `npx electron-vite build` → builds with no errors.

- [ ] **Step 8: Commit**

```bash
git add src/main/mapCatalog.ts src/main/index.ts src/main/ipc.ts src/shared/ipc.ts src/shared/api.ts src/preload/index.ts src/renderer/index.html tests/helpers/fakeControlApi.ts tests/main/mapCatalog.test.ts
git commit -m "feat: serve the map catalog and pictures to the study window"
```

---

### Task 5: Remembering the map tab and the Maps section

**Files:**
- Modify: `src/shared/studyPrefs.ts`, `src/shared/panels.ts`, `src/main/userDb.ts`
- Test: `tests/shared/studyPrefs.test.ts`, `tests/main/userDb.test.ts`

**Interfaces:**
- Consumes: `MapView` (Task 1), `normalizeMapView` (Task 2).
- Produces: `ReadingFront = 'text' | 'map'`; `OpenMap { id: string; view: MapView }`; `StudyPrefs.map: OpenMap | null` and `StudyPrefs.front: ReadingFront` (defaults `null`, `'text'`); panel name `'maps'` (open the first time).

- [ ] **Step 1: Write the failing tests**

Append to `tests/shared/studyPrefs.test.ts` (it already imports `describe`, `expect`, `it`, `DEFAULT_STUDY_PREFS` and `normalizeStudyPrefs`; add any of these that are missing):

```ts
describe('normalizeStudyPrefs: the map tab', () => {
  const view = { cx: 0.3, cy: 0.6, w: 0.5, h: 0.4 }

  it('starts with no map and the text in front', () => {
    expect(DEFAULT_STUDY_PREFS.map).toBeNull()
    expect(DEFAULT_STUDY_PREFS.front).toBe('text')
  })

  it('keeps an open map, its view and the tab in front', () => {
    const p = normalizeStudyPrefs({ map: { id: 'biblica-acts-13', view }, front: 'map' })
    expect(p.map).toEqual({ id: 'biblica-acts-13', view })
    expect(p.front).toBe('map')
  })

  it('drops a map with a bad id or view, and puts the text in front without a map', () => {
    expect(normalizeStudyPrefs({ map: { id: '', view }, front: 'map' })).toMatchObject({ map: null, front: 'text' })
    expect(normalizeStudyPrefs({ map: { id: 'x', view: { cx: 9 } }, front: 'map' })).toMatchObject({ map: null, front: 'text' })
    expect(normalizeStudyPrefs({ front: 'map' }).front).toBe('text')
    expect(normalizeStudyPrefs({ map: { id: 'x', view }, front: 'sideways' }).front).toBe('text')
  })
})
```

In `tests/main/userDb.test.ts`, inside `describe('UserDb panel collapse', ...)`, add:

```ts
  it('starts with the Maps section open and remembers it', () => {
    const path = newPath()
    const db = open(path)
    expect(db.getPanelCollapsed('maps')).toBe(false)
    db.setPanelCollapsed('maps', true)
    db.close()
    opened.pop()
    expect(open(path).getPanelCollapsed('maps')).toBe(true)
  })
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/shared/studyPrefs.test.ts tests/main/userDb.test.ts` → FAIL (typecheck errors on `map`, `front`, `'maps'`, or failed expectations).

- [ ] **Step 3: Change `src/shared/studyPrefs.ts`**

Add the imports:

```ts
import type { MapView } from './maps'
import { normalizeMapView } from './mapView'
```

After `export type ReadingViewMode = ...` add:

```ts
/** What the reading pane shows: the text, or the open map. */
export type ReadingFront = 'text' | 'map'

/** The map open in the reading pane, and the part of it being looked at. */
export interface OpenMap {
  id: string
  view: MapView
}
```

In `StudyPrefs` add after `chapter: ChapterRef`:

```ts
  map: OpenMap | null
  front: ReadingFront
```

In `DEFAULT_STUDY_PREFS` add after `chapter: FIRST_CHAPTER,`:

```ts
  map: null,
  front: 'text',
```

In `normalizeStudyPrefs`, before `return {` add:

```ts
  const m = obj(r.map)
  const view = normalizeMapView(m.view)
  const map = typeof m.id === 'string' && m.id !== '' && view ? { id: m.id, view } : null
```

and after `chapter: normalizeChapter(r.chapter),` add:

```ts
    map,
    front: map && r.front === 'map' ? 'map' : 'text',
```

- [ ] **Step 4: Add the panel**

`src/shared/panels.ts`: change `PANEL_NAMES` to

```ts
export const PANEL_NAMES = ['find', 'study', 'browse', 'search', 'lists', 'strongs', 'display', 'maps'] as const
```

`src/main/userDb.ts`: add to `PANEL_KEYS` after `display: 'displaySectionCollapsed',`:

```ts
  maps: 'mapsSectionCollapsed',
```

- [ ] **Step 5: Run to see them pass**

Run: `npm test -- tests/shared/studyPrefs.test.ts tests/main/userDb.test.ts` → PASS. Then `npm test` and `npm run typecheck` → all pass (fix any test that builds a full `StudyPrefs` literal by adding `map: null, front: 'text'`).

- [ ] **Step 6: Commit**

```bash
git add src/shared/studyPrefs.ts src/shared/panels.ts src/main/userDb.ts tests/shared/studyPrefs.test.ts tests/main/userDb.test.ts
git commit -m "feat: remember the open map, its view, the tab in front and the Maps section"
```

---

### Task 6: The map viewer

**Files:**
- Create: `src/renderer/src/control/MapViewer.tsx`
- Modify: `src/renderer/src/control/control.css`
- Test: `tests/renderer/MapViewer.test.tsx`

**Interfaces:**
- Consumes: `MapEntry`, `MapView`, `mapUrl` (Task 1); `viewToCamera`, `cameraToView`, `zoomAt`, `panBy`, `cameraTransform`, `WHOLE_VIEW`, `Size`, `Camera` (Task 2).
- Produces: `<MapViewer map={MapEntry} view={MapView} onView={(view: MapView) => void} />`, a controlled component: it never holds the view itself.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/MapViewer.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapViewer } from '../../src/renderer/src/control/MapViewer'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import type { MapView } from '../../src/shared/maps'
import { ACTS_13, sizedResizeObserver } from '../helpers/fakeMaps'

let root: Root
let host: HTMLDivElement
const onView = vi.fn<(view: MapView) => void>()

// ACTS_13 is 4000 x 3000 and the viewer 800 x 600, so the whole map is drawn at scale 0.2.
function render(view: MapView = WHOLE_VIEW) {
  act(() => root.render(<MapViewer map={ACTS_13} view={view} onView={onView} />))
}
const viewer = () => host.querySelector<HTMLElement>('.map-viewer')!
const img = () => host.querySelector<HTMLImageElement>('.map-viewer__img')
const fire = (el: Element, event: Event) => act(() => void el.dispatchEvent(event))
const button = (title: string) => host.querySelector<HTMLButtonElement>(`button[title="${title}"]`)!

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(800, 600) })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onView.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MapViewer', () => {
  it('draws the whole map, fitted and centred, with its credit line', () => {
    render()
    expect(img()!.getAttribute('src')).toBe('bible-map://biblica-acts-13/')
    expect(img()!.style.transform).toBe('translate(0px, 0px) scale(0.2)')
    expect(viewer().textContent).toContain('Map: Biblica, Inc., open.bible, CC BY-SA 4.0')
  })

  it('zooms toward the pointer with the wheel', () => {
    render()
    viewer().getBoundingClientRect = () => new DOMRect(0, 0, 800, 600)
    fire(viewer(), new WheelEvent('wheel', { bubbles: true, deltaY: -100, clientX: 400, clientY: 300 }))
    const v = onView.mock.lastCall![0]
    expect(v.cx).toBeCloseTo(0.5)
    expect(v.w).toBeCloseTo(1 / 1.2)
  })

  it('moves the map when dragged', () => {
    render()
    fire(viewer(), new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 }))
    fire(viewer(), new MouseEvent('pointermove', { bubbles: true, clientX: 150, clientY: 100 }))
    fire(viewer(), new MouseEvent('pointerup', { bubbles: true, clientX: 150, clientY: 100 }))
    // 50 screen pixels at scale 0.2 are 250 map pixels: the centre moves from 2000 to 1750.
    expect(onView.mock.lastCall![0].cx).toBeCloseTo(1750 / 4000)
    onView.mockClear()
    fire(viewer(), new MouseEvent('pointermove', { bubbles: true, clientX: 300, clientY: 100 }))
    expect(onView).not.toHaveBeenCalled()
  })

  it('zooms with + and −, and ⤢ shows the whole map', () => {
    render()
    fire(button('Zoom in'), new MouseEvent('click', { bubbles: true }))
    expect(onView.mock.lastCall![0].w).toBeCloseTo(1 / 1.5)
    render(onView.mock.lastCall![0])
    fire(button('Zoom out'), new MouseEvent('click', { bubbles: true }))
    expect(onView.mock.lastCall![0].w).toBeCloseTo(1)
    fire(button('Whole map'), new MouseEvent('click', { bubbles: true }))
    expect(onView.mock.lastCall![0]).toEqual(WHOLE_VIEW)
  })

  it('does not start a drag from its buttons', () => {
    render()
    fire(button('Zoom in'), new MouseEvent('pointerdown', { bubbles: true, clientX: 0, clientY: 0 }))
    fire(viewer(), new MouseEvent('pointermove', { bubbles: true, clientX: 90, clientY: 0 }))
    expect(onView).not.toHaveBeenCalled()
  })

  it('says so when the picture cannot be loaded', () => {
    render()
    fire(img()!, new Event('error'))
    expect(img()).toBeNull()
    expect(viewer().textContent).toContain('This map could not be loaded.')
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/renderer/MapViewer.test.tsx` → FAIL, module not found.

- [ ] **Step 3: Write `src/renderer/src/control/MapViewer.tsx`**

```tsx
import { useEffect, useRef, useState, type PointerEvent as ReactPointerEvent, type WheelEvent as ReactWheelEvent } from 'react'
import { mapUrl, type MapEntry, type MapView } from '../../../shared/maps'
import { cameraToView, cameraTransform, panBy, viewToCamera, WHOLE_VIEW, zoomAt, type Camera, type Point, type Size } from '../../../shared/mapView'

interface Props {
  map: MapEntry
  view: MapView
  onView(view: MapView): void
}

const WHEEL_STEP = 1.2
const BUTTON_STEP = 1.5

/** The open map in the reading pane: the wheel zooms toward the pointer and dragging moves it. */
export function MapViewer({ map, view, onView }: Props) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [failed, setFailed] = useState(false)
  const drag = useRef<Point | null>(null)

  useEffect(() => setFailed(false), [map.id])

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [])

  const cam = size.width > 0 && size.height > 0 ? viewToCamera(view, map, size) : null
  const apply = (next: Camera) => onView(cameraToView(next, map, size))
  const zoom = (factor: number, at: Point = { x: size.width / 2, y: size.height / 2 }) => {
    if (cam) apply(zoomAt(cam, factor, at, map, size))
  }

  const handleWheel = (e: ReactWheelEvent<HTMLDivElement>) => {
    const r = e.currentTarget.getBoundingClientRect()
    zoom(e.deltaY < 0 ? WHEEL_STEP : 1 / WHEEL_STEP, { x: e.clientX - r.left, y: e.clientY - r.top })
  }

  const handlePointerDown = (e: ReactPointerEvent<HTMLDivElement>) => {
    if ((e.target as HTMLElement).closest('button')) return
    drag.current = { x: e.clientX, y: e.clientY }
    e.currentTarget.setPointerCapture?.(e.pointerId)
  }

  const handlePointerMove = (e: ReactPointerEvent<HTMLDivElement>) => {
    const from = drag.current
    if (!from || !cam) return
    drag.current = { x: e.clientX, y: e.clientY }
    apply(panBy(cam, e.clientX - from.x, e.clientY - from.y, map, size))
  }

  const endDrag = () => {
    drag.current = null
  }

  return (
    <div
      className="map-viewer"
      ref={box}
      aria-label={`Map: ${map.title}`}
      onWheel={handleWheel}
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={endDrag}
      onPointerCancel={endDrag}
    >
      {failed ? (
        <p className="map-viewer__error">This map could not be loaded.</p>
      ) : (
        cam && (
          <img
            className="map-viewer__img"
            src={mapUrl(map.id)}
            alt={map.title}
            width={map.width}
            height={map.height}
            draggable={false}
            style={{ transform: cameraTransform(cam, size) }}
            onError={() => setFailed(true)}
          />
        )
      )}
      <div className="map-viewer__zoom">
        <button type="button" className="icon-btn" title="Zoom in" onClick={() => zoom(BUTTON_STEP)}>
          +
        </button>
        <button type="button" className="icon-btn" title="Zoom out" onClick={() => zoom(1 / BUTTON_STEP)}>
          −
        </button>
        <button type="button" className="icon-btn" title="Whole map" onClick={() => onView(WHOLE_VIEW)}>
          ⤢
        </button>
      </div>
      <div className="map-viewer__credit">{map.credit}</div>
    </div>
  )
}
```

- [ ] **Step 4: Add the styles to the end of `src/renderer/src/control/control.css`**

```css
.map-viewer {
  position: relative;
  flex: 1;
  min-height: 0;
  overflow: hidden;
  background: var(--bg);
  cursor: grab;
  touch-action: none;
  user-select: none;
}

.map-viewer:active {
  cursor: grabbing;
}

.map-viewer__img {
  position: absolute;
  left: 0;
  top: 0;
  max-width: none;
  transform-origin: 0 0;
}

.map-viewer__zoom {
  position: absolute;
  top: 8px;
  right: 8px;
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.map-viewer__zoom .icon-btn {
  width: 30px;
  height: 30px;
  border: 1px solid var(--border);
  border-radius: 4px;
  background: var(--panel);
  color: var(--text);
  font-size: 16px;
}

.map-viewer__credit {
  position: absolute;
  left: 0;
  right: 0;
  bottom: 0;
  padding: 2px 8px;
  background: color-mix(in srgb, var(--panel) 85%, transparent);
  color: var(--muted);
  font-size: 11px;
}

.map-viewer__error {
  margin: 2em;
  color: var(--error);
}
```

- [ ] **Step 5: Run to see them pass**

Run: `npm test -- tests/renderer/MapViewer.test.tsx tests/renderer/themeCss.test.ts` → PASS. `npm run typecheck` → clean.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/MapViewer.tsx src/renderer/src/control/control.css tests/renderer/MapViewer.test.tsx
git commit -m "feat: zoomable map viewer with wheel, drag, buttons and credit line"
```

---

### Task 7: The Maps section

**Files:**
- Create: `src/renderer/src/control/MapsPanel.tsx`
- Modify: `src/renderer/src/control/control.css`
- Test: `tests/renderer/MapsPanel.test.tsx`

**Interfaces:**
- Consumes: `MapEntry`, `mapsForChapter`, `filterMaps`, `groupByPeriod`, `MAP_SOURCE_LABEL`, `mapUrl` (Task 1); `ChapterRef`, `chapterLabel` from `src/shared/chapters.ts`.
- Produces: `<MapsPanel maps={MapEntry[]} chapter={ChapterRef} presenting={boolean} onOpen={(id: string) => void} onShow={(id: string) => void} />`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/MapsPanel.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { MapsPanel } from '../../src/renderer/src/control/MapsPanel'
import type { ChapterRef } from '../../src/shared/chapters'
import { SAMPLE_MAPS } from '../helpers/fakeMaps'

let root: Root
let host: HTMLDivElement
const onOpen = vi.fn()
const onShow = vi.fn()

function render(chapter: ChapterRef, presenting = false) {
  act(() => root.render(<MapsPanel maps={SAMPLE_MAPS} chapter={chapter} presenting={presenting} onOpen={onOpen} onShow={onShow} />))
}
const texts = (selector: string) => [...host.querySelectorAll(selector)].map(e => e.textContent)
const item = (title: string, within = '.maps__all') =>
  [...host.querySelectorAll<HTMLElement>(`${within} .maps__item`)].find(b => b.textContent?.startsWith(title))!
const fire = (el: Element, event: Event) => act(() => void el.dispatchEvent(event))
const click = (el: Element) => fire(el, new MouseEvent('click', { bubbles: true }))
const buttonText = (label: string) => [...host.querySelectorAll<HTMLButtonElement>('button')].find(b => b.textContent === label)

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
  onOpen.mockClear()
  onShow.mockClear()
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MapsPanel', () => {
  it("lists the chapter's maps first, closest first, then all maps by period", () => {
    render({ bookId: 44, chapter: 13 })
    expect(host.querySelector('.maps__chapter h4')!.textContent).toBe('For Acts 13')
    expect(texts('.maps__chapter .maps__item')).toEqual(['Acts 13 Biblica', "Paul's Journeys Biblica"])
    expect(texts('.maps__all h4')).toEqual(['Patriarchs and Exodus', 'Life of Jesus', 'Acts and the Letters'])
    expect(item('Palestine in the time of Christ').textContent).toContain('Smith 1915')
  })

  it('shows no chapter part when no map is tagged with the chapter', () => {
    render({ bookId: 1, chapter: 1 })
    expect(host.querySelector('.maps__chapter')).toBeNull()
  })

  it('filters all maps by title, but not the chapter part', () => {
    render({ bookId: 44, chapter: 13 })
    const input = host.querySelector<HTMLInputElement>('.maps__filter')!
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'exodus')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(texts('.maps__all .maps__item')).toEqual(['The Exodus and Conquest of Canaan Biblica'])
    expect(texts('.maps__chapter .maps__item')).toHaveLength(2)
    act(() => {
      Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')!.set!.call(input, 'nineveh')
      input.dispatchEvent(new Event('input', { bubbles: true }))
    })
    expect(host.querySelector('.maps__all')!.textContent).toContain('No map titles contain')
  })

  it('selects a map and shows its picture with Open; Show on display only while presenting', () => {
    render({ bookId: 1, chapter: 1 })
    expect(host.querySelector('.maps__preview')).toBeNull()
    click(item('Acts 13'))
    expect(item('Acts 13').getAttribute('aria-pressed')).toBe('true')
    expect(host.querySelector('.maps__preview img')!.getAttribute('src')).toBe('bible-map://biblica-acts-13/')
    expect(buttonText('Show on display')).toBeUndefined()
    click(buttonText('Open')!)
    expect(onOpen).toHaveBeenCalledWith('biblica-acts-13')
    render({ bookId: 1, chapter: 1 }, true)
    click(buttonText('Show on display')!)
    expect(onShow).toHaveBeenCalledWith('biblica-acts-13')
  })

  it('opens a map with a double-click or Enter', () => {
    render({ bookId: 1, chapter: 1 })
    fire(item('Acts 13'), new MouseEvent('dblclick', { bubbles: true }))
    expect(onOpen).toHaveBeenLastCalledWith('biblica-acts-13')
    fire(item("Paul's Journeys"), new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }))
    expect(onOpen).toHaveBeenLastCalledWith('biblica-pauls-journeys')
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/renderer/MapsPanel.test.tsx` → FAIL, module not found.

- [ ] **Step 3: Write `src/renderer/src/control/MapsPanel.tsx`**

```tsx
import { useState } from 'react'
import { chapterLabel, type ChapterRef } from '../../../shared/chapters'
import { filterMaps, groupByPeriod, MAP_SOURCE_LABEL, mapsForChapter, mapUrl, type MapEntry } from '../../../shared/maps'

interface Props {
  maps: MapEntry[]
  /** The chapter open in the reading pane: its maps are listed first. */
  chapter: ChapterRef
  presenting: boolean
  onOpen(id: string): void
  onShow(id: string): void
}

/** The Maps section: maps for the chapter being read, then all maps by period, with a filter and a preview. */
export function MapsPanel({ maps, chapter, presenting, onOpen, onShow }: Props) {
  const [filter, setFilter] = useState('')
  const [selected, setSelected] = useState<string | null>(null)
  const forChapter = mapsForChapter(maps, chapter)
  const groups = groupByPeriod(filterMaps(maps, filter))
  const chosen = maps.find(m => m.id === selected) ?? null

  const item = (m: MapEntry) => (
    <li key={m.id}>
      <button
        type="button"
        className={`maps__item${m.id === selected ? ' is-selected' : ''}`}
        aria-pressed={m.id === selected}
        onClick={() => setSelected(m.id)}
        onDoubleClick={() => onOpen(m.id)}
        onKeyDown={e => {
          if (e.key !== 'Enter') return
          e.preventDefault()
          onOpen(m.id)
        }}
      >
        {m.title} <span className="maps__source">{MAP_SOURCE_LABEL[m.source]}</span>
      </button>
    </li>
  )

  return (
    <div className="maps">
      {forChapter.length > 0 && (
        <div className="maps__chapter">
          <h4 className="maps__heading">For {chapterLabel(chapter)}</h4>
          <ul className="maps__list">{forChapter.map(item)}</ul>
        </div>
      )}
      <input
        className="maps__filter"
        type="search"
        placeholder="Filter maps"
        aria-label="Filter maps"
        value={filter}
        onChange={e => setFilter(e.target.value)}
      />
      <div className="maps__all">
        {groups.map(g => (
          <div key={g.period}>
            <h4 className="maps__heading">{g.period}</h4>
            <ul className="maps__list">{g.maps.map(item)}</ul>
          </div>
        ))}
        {groups.length === 0 && <p className="muted">No map titles contain “{filter.trim()}”.</p>}
      </div>
      {chosen && (
        <div className="maps__preview">
          <img src={mapUrl(chosen.id)} alt={chosen.title} draggable={false} />
          <div className="maps__actions">
            <button type="button" className="btn" onClick={() => onOpen(chosen.id)}>
              Open
            </button>
            {presenting && (
              <button type="button" className="btn" onClick={() => onShow(chosen.id)}>
                Show on display
              </button>
            )}
          </div>
        </div>
      )}
    </div>
  )
}
```

- [ ] **Step 4: Add the styles to the end of `src/renderer/src/control/control.css`**

```css
.maps {
  display: flex;
  flex-direction: column;
  gap: 6px;
  height: 100%;
  min-height: 0;
}

.maps__chapter {
  padding: 4px 6px;
  border: 1px solid var(--border);
  border-radius: 4px;
}

.maps__heading {
  margin: 6px 0 2px;
  color: var(--muted);
  font-size: 11px;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.maps__list {
  margin: 0;
  padding: 0;
  list-style: none;
}

.maps__item {
  display: block;
  width: 100%;
  padding: 2px 6px;
  border: none;
  border-radius: 3px;
  background: none;
  color: var(--text);
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.maps__item:hover {
  background: var(--hover);
}

.maps__item.is-selected {
  background: var(--current);
}

.maps__source {
  color: var(--muted);
  font-size: 11px;
}

.maps__all {
  flex: 1;
  min-height: 80px;
  overflow-y: auto;
}

.maps__preview img {
  display: block;
  width: 100%;
  max-height: 160px;
  object-fit: contain;
  background: var(--bg);
}

.maps__actions {
  display: flex;
  gap: 6px;
  margin-top: 4px;
}
```

- [ ] **Step 5: Run to see them pass**

Run: `npm test -- tests/renderer/MapsPanel.test.tsx tests/renderer/themeCss.test.ts` → PASS. `npm run typecheck` → clean.

- [ ] **Step 6: Commit**

```bash
git add src/renderer/src/control/MapsPanel.tsx src/renderer/src/control/control.css tests/renderer/MapsPanel.test.tsx
git commit -m "feat: Maps section with chapter suggestions, periods, filter and preview"
```

---

### Task 8: The map tab in the study window

**Files:**
- Create: `src/renderer/src/control/useMapTab.ts`
- Modify: `src/renderer/src/control/ReadingPane.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/reading.css`
- Test: `tests/renderer/useMapTab.test.tsx`, `tests/renderer/MapTab.test.tsx`

**Interfaces:**
- Consumes: `MapViewer` (Task 6), `MapsPanel` (Task 7), `ControlApi.getMapCatalog` (Task 4), `StudyPrefs.map/front`, `ReadingFront`, panel `'maps'` (Task 5), `WHOLE_VIEW` (Task 2).
- Produces: `useMapTab(catalog: MapEntry[] | null, prefs: StudyPrefs | null, update: (patch: Partial<StudyPrefs>) => void): MapTab` with `MapTab { entry: MapEntry | null; view: MapView; front: ReadingFront; open(id); setView(view); setFront(front); close() }`. In `ControlScreen`: state `maps: MapEntry[] | null`, `mapTab: MapTab`, `mapFront: boolean`, `toText(): void`. Task 10 builds on these names.

- [ ] **Step 1: Write the failing hook tests**

`tests/renderer/useMapTab.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act, useState } from 'react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { useMapTab } from '../../src/renderer/src/control/useMapTab'
import type { MapEntry } from '../../src/shared/maps'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import { DEFAULT_STUDY_PREFS, type StudyPrefs } from '../../src/shared/studyPrefs'
import { ACTS_13, PAUL, SAMPLE_MAPS } from '../helpers/fakeMaps'
import { renderHook } from '../helpers/renderHook'

const ZOOMED = { cx: 0.4, cy: 0.6, w: 0.3, h: 0.3 }

function setup(catalog: MapEntry[] | null, initial: StudyPrefs = DEFAULT_STUDY_PREFS) {
  const update = vi.fn()
  return renderHook(() => {
    const [prefs, setPrefs] = useState(initial)
    const tab = useMapTab(catalog, prefs, patch => {
      update(patch)
      setPrefs(p => ({ ...p, ...patch }))
    })
    return { tab, prefs, update }
  })
}

beforeEach(() => vi.useFakeTimers())
afterEach(() => vi.useRealTimers())

describe('useMapTab', () => {
  it('starts with no map and the text in front', () => {
    const h = setup(SAMPLE_MAPS)
    expect(h.current.tab).toMatchObject({ entry: null, front: 'text', view: WHOLE_VIEW })
  })

  it('opens a map whole, in front, and remembers it', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    expect(h.current.tab).toMatchObject({ entry: ACTS_13, front: 'map', view: WHOLE_VIEW })
    expect(h.current.prefs).toMatchObject({ map: { id: ACTS_13.id, view: WHOLE_VIEW }, front: 'map' })
  })

  it('shows a new view at once and saves it once the view stays still', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    h.current.update.mockClear()
    act(() => h.current.tab.setView({ ...ZOOMED, cx: 0.1 }))
    act(() => h.current.tab.setView(ZOOMED))
    expect(h.current.tab.view).toEqual(ZOOMED)
    expect(h.current.update).not.toHaveBeenCalled()
    act(() => vi.advanceTimersByTime(500))
    expect(h.current.update).toHaveBeenCalledTimes(1)
    expect(h.current.prefs.map).toEqual({ id: ACTS_13.id, view: ZOOMED })
  })

  it('keeps the view when the same map is opened again, and starts whole for another', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    act(() => h.current.tab.setView(ZOOMED))
    act(() => h.current.tab.setFront('text'))
    act(() => h.current.tab.open(ACTS_13.id))
    expect(h.current.tab).toMatchObject({ front: 'map', view: ZOOMED })
    act(() => h.current.tab.open(PAUL.id))
    expect(h.current.tab).toMatchObject({ entry: PAUL, view: WHOLE_VIEW })
  })

  it('closes the map, and a pending save does not bring it back', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.open(ACTS_13.id))
    act(() => h.current.tab.setView(ZOOMED))
    act(() => h.current.tab.close())
    act(() => vi.advanceTimersByTime(1000))
    expect(h.current.tab).toMatchObject({ entry: null, front: 'text' })
    expect(h.current.prefs.map).toBeNull()
  })

  it('takes the remembered map and view', () => {
    const h = setup(SAMPLE_MAPS, { ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view: ZOOMED }, front: 'map' })
    expect(h.current.tab).toMatchObject({ entry: ACTS_13, front: 'map', view: ZOOMED })
  })

  it('forgets a remembered map that is no longer in the catalog', () => {
    const h = setup(SAMPLE_MAPS, { ...DEFAULT_STUDY_PREFS, map: { id: 'gone', view: ZOOMED }, front: 'map' })
    expect(h.current.tab).toMatchObject({ entry: null, front: 'text' })
    expect(h.current.prefs).toMatchObject({ map: null, front: 'text' })
  })

  it('waits for the catalog before forgetting anything', () => {
    const h = setup(null, { ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view: ZOOMED }, front: 'map' })
    expect(h.current.update).not.toHaveBeenCalled()
    expect(h.current.tab.front).toBe('text')
  })

  it('does not save the tab in front again when it has not changed', () => {
    const h = setup(SAMPLE_MAPS)
    act(() => h.current.tab.setFront('text'))
    expect(h.current.update).not.toHaveBeenCalled()
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/renderer/useMapTab.test.tsx` → FAIL, module not found.

- [ ] **Step 3: Write `src/renderer/src/control/useMapTab.ts`**

```ts
import { useEffect, useRef, useState } from 'react'
import type { MapEntry, MapView } from '../../../shared/maps'
import { WHOLE_VIEW } from '../../../shared/mapView'
import type { ReadingFront, StudyPrefs } from '../../../shared/studyPrefs'

/** How long the view must stay still before it is saved. */
const SAVE_AFTER_MS = 500

export interface MapTab {
  /** The open map, or null when there is none (or the catalog has not loaded yet). */
  entry: MapEntry | null
  /** The part of the open map being looked at. */
  view: MapView
  /** What the reading pane shows; always 'text' without a map. */
  front: ReadingFront
  open(id: string): void
  setView(view: MapView): void
  setFront(front: ReadingFront): void
  close(): void
}

/** The reading pane's map tab: which map is open, how it is zoomed, and which tab is in front. All remembered. */
export function useMapTab(
  catalog: MapEntry[] | null,
  prefs: StudyPrefs | null,
  update: (patch: Partial<StudyPrefs>) => void,
): MapTab {
  const saved = prefs?.map ?? null
  const entry = saved && catalog ? (catalog.find(m => m.id === saved.id) ?? null) : null
  const [view, setViewState] = useState<MapView>(WHOLE_VIEW)
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const savedFront = prefs?.front ?? 'text'

  const cancelSave = () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
  }

  // The remembered view, once the settings have loaded or when another map opens.
  useEffect(() => {
    if (saved) setViewState(saved.view)
  }, [saved?.id, prefs !== null])

  // A remembered map that is no longer in the catalog is forgotten.
  useEffect(() => {
    if (catalog && saved && !entry) update({ map: null, front: 'text' })
  }, [catalog, saved?.id])

  useEffect(() => cancelSave, [])

  return {
    entry,
    view,
    front: entry ? savedFront : 'text',
    open: id => {
      cancelSave()
      if (saved?.id === id) {
        // The same map: keep (and save) the newest view, and bring it forward.
        update({ map: { id, view }, front: 'map' })
        return
      }
      setViewState(WHOLE_VIEW)
      update({ map: { id, view: WHOLE_VIEW }, front: 'map' })
    },
    setView: next => {
      if (!saved) return
      setViewState(next)
      cancelSave()
      const id = saved.id
      timer.current = setTimeout(() => {
        timer.current = null
        update({ map: { id, view: next } })
      }, SAVE_AFTER_MS)
    },
    setFront: front => {
      if (front !== savedFront) update({ front })
    },
    close: () => {
      cancelSave()
      update({ map: null, front: 'text' })
    },
  }
}
```

- [ ] **Step 4: Run the hook tests to see them pass**

Run: `npm test -- tests/renderer/useMapTab.test.tsx` → PASS.

- [ ] **Step 5: Write the failing study-window tests**

`tests/renderer/MapTab.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import { DEFAULT_STUDY_PREFS } from '../../src/shared/studyPrefs'
import { ACTS_13, SAMPLE_MAPS } from '../helpers/fakeMaps'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, passages, press, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

const withMaps: Partial<ControlApi> = { getMapCatalog: async () => SAMPLE_MAPS }
const mapItem = (title: string) => all('.maps__all .maps__item').find(b => b.textContent?.startsWith(title))
const tabs = () => all('.reading-tabs [role="tab"]').map(t => t.textContent)
const textHidden = () => find('.reading-pane__text')!.hidden

async function openMap(title: string) {
  await click(mapItem(title))
  await click(button('Open'))
}

describe('the map tab', () => {
  it('has no Maps section without maps', async () => {
    await openStudyWindow()
    expect(find('section[aria-label="Maps"]')).toBeNull()
  })

  it('suggests maps for the chapter being read', async () => {
    await openStudyWindow(withMaps)
    await show('acts 13')
    expect(all('.maps__chapter .maps__item').map(b => b.textContent)).toEqual(['Acts 13 Biblica', "Paul's Journeys Biblica"])
  })

  it('opens a map in a tab in front of the text, and switches back and forth', async () => {
    await openStudyWindow(withMaps)
    await show('jn 3:16')
    expect(find('.reading-tabs')).toBeNull()
    await openMap('Acts 13')
    expect(tabs()).toEqual(['John 3', 'Map: Acts 13'])
    expect(find('.map-viewer')).not.toBeNull()
    expect(textHidden()).toBe(true)
    await click(all('.reading-tabs [role="tab"]')[0])
    expect(find('.map-viewer')).toBeNull()
    expect(textHidden()).toBe(false)
    await click(all('.reading-tabs [role="tab"]')[1])
    expect(find('.map-viewer')).not.toBeNull()
  })

  it('replaces the map when another opens, and ✕ closes it', async () => {
    await openStudyWindow(withMaps)
    await openMap('Acts 13')
    await openMap("Paul's Journeys")
    expect(tabs()).toEqual(['Genesis 1', "Map: Paul's Journeys"])
    await click(button('Close map'))
    expect(find('.reading-tabs')).toBeNull()
    expect(textHidden()).toBe(false)
  })

  it('Esc brings the text forward first and keeps the selection', async () => {
    await openStudyWindow(withMaps)
    await show('jn 3:16')
    await openMap('Acts 13')
    await press('Escape')
    expect(textHidden()).toBe(false)
    expect(tabs()).toEqual(['John 3', 'Map: Acts 13'])
    expect(passages()).toEqual(['John 3:16'])
    await press('Escape')
    expect(passages()).toEqual([])
  })

  it('choosing verses brings the text forward and keeps the map tab', async () => {
    await openStudyWindow(withMaps)
    await openMap('Acts 13')
    await show('ps 23')
    expect(textHidden()).toBe(false)
    expect(tabs()).toEqual(['Psalms 23', 'Map: Acts 13'])
  })

  it('remembers the open map and the tab in front', async () => {
    const api = await openStudyWindow(withMaps)
    await openMap('Acts 13')
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(
      expect.objectContaining({ map: { id: ACTS_13.id, view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } }, front: 'map' }),
    )
  })

  it('reopens the remembered map, and forgets one that no longer exists', async () => {
    const view = { cx: 0.5, cy: 0.5, w: 1, h: 1 }
    await openStudyWindow({ ...withMaps, getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, map: { id: ACTS_13.id, view }, front: 'map' }) })
    await settle()
    expect(tabs()).toEqual(['Genesis 1', 'Map: Acts 13'])
    expect(find('.map-viewer')).not.toBeNull()
    closeStudyWindow()
    const api = await openStudyWindow({ ...withMaps, getStudyPrefs: async () => ({ ...DEFAULT_STUDY_PREFS, map: { id: 'gone', view }, front: 'map' }) })
    await settle()
    expect(find('.reading-tabs')).toBeNull()
    expect(api.setStudyPrefs).toHaveBeenLastCalledWith(expect.objectContaining({ map: null, front: 'text' }))
  })
})
```

- [ ] **Step 6: Run to see them fail**

Run: `npm test -- tests/renderer/MapTab.test.tsx` → FAIL (no Maps section, no tabs).

- [ ] **Step 7: Add the tabs to `ReadingPane.tsx`**

Change the first import to include `type ReactNode`:

```ts
import { useEffect, useLayoutEffect, useRef, useState, type MouseEvent as ReactMouseEvent, type ReactNode, type RefObject } from 'react'
```

Change the studyPrefs import to `import type { ReadingFront, ReadingText, ReadingViewMode, Theme } from '../../../shared/studyPrefs'`.

Add to `Props` after `onClear(): void`:

```ts
  /** The open map's title, or null when no map is open (then there are no tabs). */
  mapTitle: string | null
  front: ReadingFront
  onFront(front: ReadingFront): void
  onCloseMap(): void
  /** The map viewer, shown while the map tab is in front. */
  map: ReactNode
```

In the component, after `const after = nextChapter(chapter)` add:

```ts
  const showMap = props.mapTitle !== null && props.front === 'map'
```

Replace the JSX from `<main className="panel reading-pane">` down to the closing `</div>` of `reading-pane__scroll` with:

```tsx
    <main className="panel reading-pane">
      {props.mapTitle !== null && (
        <div className="reading-tabs" role="tablist" aria-label="Reading pane">
          <button
            type="button"
            role="tab"
            className="reading-tabs__tab"
            aria-selected={!showMap}
            onClick={() => props.onFront('text')}
          >
            {view === 'selected' ? 'Selected verses' : chapterLabel(chapter)}
          </button>
          <span className="reading-tabs__map">
            <button
              type="button"
              role="tab"
              className="reading-tabs__tab"
              aria-selected={showMap}
              onClick={() => props.onFront('map')}
            >
              Map: {props.mapTitle}
            </button>
            <button type="button" className="icon-btn" aria-label="Close map" title="Close map" onClick={props.onCloseMap}>
              ✕
            </button>
          </span>
        </div>
      )}
      {showMap && <div className="reading-pane__map">{props.map}</div>}

      <div className="reading-pane__text" hidden={showMap}>
        {/* the existing reading-pane__bar, passages list, error and reading-pane__scroll, unchanged */}
      </div>
```

(move the existing `reading-pane__bar` div, the `passages` list, the error paragraph and the `reading-pane__scroll` div, unchanged, inside `reading-pane__text`; the `HighlightToolbar` and `PreviewMenu` stay after it, inside `<main>`).

- [ ] **Step 8: Add the styles to the end of `src/renderer/src/control/reading.css`**

```css
.reading-pane__text {
  display: flex;
  flex: 1;
  flex-direction: column;
  min-height: 0;
}

.reading-pane__text[hidden] {
  display: none;
}

.reading-pane__map {
  display: flex;
  flex: 1;
  min-height: 0;
  margin-top: 6px;
}

.reading-tabs {
  display: flex;
  gap: 2px;
  border-bottom: 1px solid var(--border);
}

.reading-tabs__map {
  display: flex;
  align-items: center;
}

.reading-tabs__tab {
  margin-bottom: -1px;
  padding: 4px 12px;
  border: 1px solid var(--border);
  border-radius: 4px 4px 0 0;
  background: var(--button);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.reading-tabs__tab[aria-selected='true'] {
  border-bottom-color: var(--panel);
  background: var(--panel);
  font-weight: 600;
}
```

- [ ] **Step 9: Wire it into `ControlScreen.tsx`**

Add imports:

```ts
import type { MapEntry } from '../../../shared/maps'
import { MapsPanel } from './MapsPanel'
import { MapViewer } from './MapViewer'
import { useMapTab } from './useMapTab'
```

After `const { folded, fold } = usePanels()` add:

```ts
  const [maps, setMaps] = useState<MapEntry[] | null>(null)
  const mapTab = useMapTab(maps, savedPrefs, updatePrefs)
  const mapFront = mapTab.front === 'map' && mapTab.entry !== null
  // Choosing or reading verses shows the text.
  const toText = () => mapTab.setFront('text')
```

In the first `useEffect` (the one calling `a.getStyles()`), add:

```ts
    void a.getMapCatalog().then(setMaps, () => setMaps([]))
```

Bring the text forward when verses are chosen or a chapter is opened:
- in `show`, after `if (!(await selection.set(result.groups))) return` add `toText()`;
- in `readChapter`, first line `toText()`;
- in `picked`, first line `toText()`.

In the Esc handling, add `mapFront` and `toText` to both `latest` objects:

```ts
  const latest = useRef({ presenting, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText, words, dropWords, mapFront, toText })
  latest.current = { presenting, clear, helpOpen, dialogOpen, openSearch, scrollPane, stepText, words, dropWords, mapFront, toText }
```

and change the `clear` branch to:

```ts
      else if (action.type === 'clear') {
        // Esc first brings the text forward from the map, then drops dragged words, then clears.
        if (cur.mapFront) cur.toText()
        else if (cur.words.length > 0) cur.dropWords()
        else cur.clear()
      }
```

Pass the tab to `ReadingPane` (after `onClear={clear}`):

```tsx
          mapTitle={mapTab.entry?.title ?? null}
          front={mapTab.front}
          onFront={mapTab.setFront}
          onCloseMap={mapTab.close}
          map={mapTab.entry && <MapViewer map={mapTab.entry} view={mapTab.view} onView={mapTab.setView} />}
```

Add the Maps section in the Study column, between the Display section and the Strong's section:

```tsx
          {maps && maps.length > 0 && (
            <Section title="Maps" folded={folded.maps} onFold={f => fold('maps', f)}>
              <MapsPanel maps={maps} chapter={reading.chapter} presenting={false} onOpen={mapTab.open} onShow={mapTab.open} />
            </Section>
          )}
```

(Task 10 replaces `presenting={false}` and `onShow`.)

- [ ] **Step 10: Run the tests to see them pass**

Run: `npm test -- tests/renderer/MapTab.test.tsx tests/renderer/useMapTab.test.tsx tests/renderer/ReadingPane.test.tsx tests/renderer/StudyWindow.test.tsx` → PASS. If `ReadingPane.test.tsx` renders `ReadingPane` directly, add `mapTitle={null} front="text" onFront={() => {}} onCloseMap={() => {}} map={null}` to its props there. Then `npm test` and `npm run typecheck` → all pass.

- [ ] **Step 11: Commit**

```bash
git add src/renderer/src/control/useMapTab.ts src/renderer/src/control/ReadingPane.tsx src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/reading.css tests/renderer/useMapTab.test.tsx tests/renderer/MapTab.test.tsx tests/renderer/ReadingPane.test.tsx
git commit -m "feat: open maps in a remembered tab in the reading pane"
```

---

### Task 9: Maps on the display

**Files:**
- Create: `src/renderer/src/verse/MapDisplay.tsx`
- Modify: `src/shared/types.ts`, `src/shared/presenting.ts`, `src/main/ipc.ts`, `src/renderer/src/verse/DisplayLayout.tsx`, `src/renderer/src/verse/verse.css`, `src/renderer/src/display/DisplayScreen.tsx`, `src/renderer/src/control/PreviewPanel.tsx`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/usePresenting.ts`
- Test: `tests/shared/presenting.test.ts`, `tests/renderer/MapDisplay.test.tsx`, `tests/renderer/DisplayLayout.test.tsx`, `tests/renderer/DisplayScreen.test.tsx`

**Interfaces:**
- Consumes: `DisplayMap`, `mapUrl` (Task 1); `viewToCamera`, `cameraTransform`, `Size` (Task 2); `DisplayLogo`.
- Produces: `DisplayState.map: DisplayMap | null`; `Shown.map: DisplayMap | null` (`NOTHING_SHOWN.map === null`); `wouldChange` and `shownLabel` include the map; `toDisplayState` passes it; `<MapDisplay map styles />`; `DisplayLayout` and `PreviewPanel` take `map: DisplayMap | null`.

- [ ] **Step 1: Write the failing tests**

In `tests/shared/presenting.test.ts`: change the `shown` helper to add `map: null` to the object it returns, add `import type { DisplayMap } from '../../src/shared/maps'`, and append:

```ts
describe('maps', () => {
  const map = (cx = 0.5): DisplayMap => ({
    id: 'biblica-acts-13', title: 'Acts 13', credit: 'c', width: 4000, height: 3000, view: { cx, cy: 0.5, w: 1, h: 1 },
  })
  const onMap = (m: DisplayMap): Shown => ({ ...NOTHING_SHOWN, map: m })

  it('changes when the map or its view changes, ignoring float noise', () => {
    expect(wouldChange(onMap(map()), onMap(map()))).toBe(false)
    expect(wouldChange(onMap(map(0.5)), onMap(map(0.5 + 1e-9)))).toBe(false)
    expect(wouldChange(onMap(map(0.5)), onMap(map(0.6)))).toBe(true)
    expect(wouldChange(onMap(map()), onMap({ ...map(), id: 'other' }))).toBe(true)
    expect(wouldChange(shown('jn 3:16'), onMap(map()))).toBe(true)
  })

  it('names the map on the display', () => {
    expect(shownLabel(onMap(map()), false)).toBe('Map: Acts 13')
    expect(shownLabel(onMap(map()), true)).toBe('Map: Acts 13 (blank)')
  })

  it('sends the map', () => {
    expect(toDisplayState(onMap(map()), false)).toEqual({ groups: [], strongs: null, blank: false, map: map() })
  })
})
```

and change the existing `toDisplayState(NOTHING_SHOWN, true)` expectation to `{ groups: [], strongs: null, blank: true, map: null }`.

`tests/renderer/MapDisplay.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act } from 'react'
import { createRoot, type Root } from 'react-dom/client'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { MapDisplay } from '../../src/renderer/src/verse/MapDisplay'
import { toDisplayMap } from '../../src/shared/maps'
import { WHOLE_VIEW } from '../../src/shared/mapView'
import { DEFAULT_STYLES } from '../../src/shared/styles'
import { ACTS_13, sizedResizeObserver } from '../helpers/fakeMaps'

let root: Root
let host: HTMLDivElement

beforeEach(() => {
  ;(globalThis as Record<string, unknown>).IS_REACT_ACT_ENVIRONMENT = true
  Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(1920, 1080) })
  host = document.body.appendChild(document.createElement('div'))
  root = createRoot(host)
})

afterEach(() => {
  act(() => root.unmount())
  host.remove()
})

describe('MapDisplay', () => {
  it('fits the viewed part to the screen, with the credit line', () => {
    act(() => root.render(<MapDisplay map={toDisplayMap(ACTS_13, WHOLE_VIEW)} styles={DEFAULT_STYLES} />))
    const img = host.querySelector<HTMLImageElement>('.map-display__img')!
    // 4000 x 3000 on 1920 x 1080: the height decides, 1080 / 3000 = 0.36.
    expect(img.style.transform).toBe('translate(240px, 0px) scale(0.36)')
    expect(img.getAttribute('src')).toBe('bible-map://biblica-acts-13/')
    expect(host.querySelector('.map-display__credit')!.textContent).toBe(ACTS_13.credit)
  })

  it('shows the logo when the picture cannot be loaded', () => {
    act(() => root.render(<MapDisplay map={toDisplayMap(ACTS_13, WHOLE_VIEW)} styles={DEFAULT_STYLES} />))
    act(() => void host.querySelector('.map-display__img')!.dispatchEvent(new Event('error')))
    expect(host.querySelector('.display-logo')).not.toBeNull()
    expect(host.querySelector('.map-display__img')).toBeNull()
  })
})
```

In `tests/renderer/DisplayLayout.test.tsx`: add `map?: DisplayMap | null` to the `render` options and pass `map={opts.map ?? null}`; import `toDisplayMap` from `src/shared/maps`, `WHOLE_VIEW` from `src/shared/mapView` and `ACTS_13`, `sizedResizeObserver` from `../helpers/fakeMaps`; set `ResizeObserver` with `Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(1920, 1080) })` at the top of the new test; and append:

```ts
  it('shows a map instead of the verses and the band, and the logo while blank', () => {
    Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(1920, 1080) })
    const map = toDisplayMap(ACTS_13, WHOLE_VIEW)
    const out = render({ map, strongs: STRONGS })
    expect(out).toContain('map-display')
    expect(out).toContain(ACTS_13.credit)
    expect(out).not.toContain('In the beginning')
    expect(out).not.toContain('strongs-band')
    const blank = render({ map, blank: true })
    expect(blank).toContain('display-logo')
    expect(blank).not.toContain('map-display')
  })
```

(`render` uses `renderToStaticMarkup`, so effects do not run: the image is not drawn there, but the credit line and the map's box are.)

In `tests/renderer/DisplayScreen.test.tsx`: change `EMPTY` to `{ groups: [], blank: false, strongs: null, map: null }` and append:

```ts
  it('shows a map sent to it', async () => {
    await act(async () => answer({ state: EMPTY, styles: DEFAULT_STYLES }))
    act(() => sendState({ ...EMPTY, map: { id: 'biblica-acts-13', title: 'Acts 13', credit: 'Map: credit', width: 4000, height: 3000, view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } } }))
    expect(host.querySelector('.map-display')).not.toBeNull()
    expect(logo()).toBeNull()
    expect(host.textContent).toContain('Map: credit')
  })
```

(`DisplayScreen.test.tsx` needs a `ResizeObserver`: add `Object.assign(globalThis, { ResizeObserver: class { observe() {} disconnect() {} } })` to its `beforeEach`.)

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/shared/presenting.test.ts tests/renderer/MapDisplay.test.tsx tests/renderer/DisplayLayout.test.tsx tests/renderer/DisplayScreen.test.tsx` → FAIL.

- [ ] **Step 3: Add the map to the state types**

`src/shared/types.ts`: add `import type { DisplayMap } from './maps'` at the top and, in `DisplayState` after `strongs`:

```ts
  /** A map to show instead of the verses, or null. */
  map: DisplayMap | null
```

`src/shared/presenting.ts` becomes:

```ts
import type { DisplayMap } from './maps'
import type { DisplayGroup, DisplayState, DisplayStrongs, RefGroup } from './types'

/** A snapshot of what was last sent to the display, or what would be sent now. */
export interface Shown {
  passages: RefGroup[]
  groups: DisplayGroup[]
  strongs: DisplayStrongs | null
  /** A map instead of verses, or null. */
  map: DisplayMap | null
}

export const NOTHING_SHOWN: Shown = { passages: [], groups: [], strongs: null, map: null }

/** Enough digits that a real move is a change and rounding noise is not. */
const round = (n: number) => Math.round(n * 1e4) / 1e4

// Highlights are left out: they reach the display by themselves.
const keyOf = ({ passages, strongs, map }: Shown) =>
  JSON.stringify([
    passages.map(p => [p.label, p.bookId, p.startChapter, p.startVerse, p.endChapter, p.endVerse]),
    // Without verses the display shows no Strong's entry either.
    strongs && passages.length > 0 ? [strongs.entry.id, strongs.mark] : null,
    map ? [map.id, round(map.view.cx), round(map.view.cy), round(map.view.w), round(map.view.h)] : null,
  ])

/** Whether sending `next` would change what the display shows. */
export const wouldChange = (shown: Shown, next: Shown) => keyOf(shown) !== keyOf(next)

export const toDisplayState = ({ groups, strongs, map }: Shown, blank: boolean): DisplayState => ({ groups, strongs, blank, map })

export function shownLabel({ passages, map }: Shown, blank: boolean): string {
  const what = map ? `Map: ${map.title}` : passages.length > 0 ? passages.map(p => p.label).join(', ') : 'nothing'
  return blank ? `${what} (blank)` : what
}
```

`src/main/ipc.ts`: change the initial state to `{ groups: [], blank: false, strongs: null, map: null }`.

`src/renderer/src/control/ControlScreen.tsx`: change the `usePresenting` call to pass `map: null`:

```ts
  const presenting = usePresenting({ passages: selection.passages, groups: selection.groups, strongs: shownStrongs, map: null })
```

(Task 10 replaces it.) Fix every other place `npm run typecheck` reports a `Shown` or `DisplayState` without `map` by adding `map: null`.

- [ ] **Step 4: Write `src/renderer/src/verse/MapDisplay.tsx`**

```tsx
import { useEffect, useRef, useState } from 'react'
import { mapUrl, type DisplayMap } from '../../../shared/maps'
import { cameraTransform, viewToCamera, type Size } from '../../../shared/mapView'
import { fontStack, type Styles } from '../../../shared/styles'
import { DisplayLogo } from './DisplayLogo'

/**
 * A map as the display (and its small picture) draws it: the part the user is looking at, fitted to this
 * screen, with its credit line. Keyed by map id where it is used, so a new map starts fresh.
 */
export function MapDisplay({ map, styles }: { map: DisplayMap; styles: Styles }) {
  const box = useRef<HTMLDivElement>(null)
  const [size, setSize] = useState<Size>({ width: 0, height: 0 })
  const [failed, setFailed] = useState(false)

  useEffect(() => {
    const el = box.current
    if (!el) return
    const ro = new ResizeObserver(([entry]) => setSize({ width: entry.contentRect.width, height: entry.contentRect.height }))
    ro.observe(el)
    return () => ro.disconnect()
  }, [failed])

  if (failed) return <DisplayLogo styles={styles} />
  const cam = size.width > 0 && size.height > 0 ? viewToCamera(map.view, map, size) : null
  return (
    <div className="map-display" ref={box} style={{ background: styles.background }}>
      {cam && (
        <img
          className="map-display__img"
          src={mapUrl(map.id)}
          alt=""
          width={map.width}
          height={map.height}
          draggable={false}
          style={{ transform: cameraTransform(cam, size) }}
          onError={() => setFailed(true)}
        />
      )}
      <div className="map-display__credit" style={{ color: styles.verse.color, fontFamily: fontStack(styles.verse.font) }}>
        {map.credit}
      </div>
    </div>
  )
}
```

Add to the end of `src/renderer/src/verse/verse.css`:

```css
.map-display {
  position: relative;
  height: 100%;
  overflow: hidden;
}

.map-display__img {
  position: absolute;
  left: 0;
  top: 0;
  max-width: none;
  transform-origin: 0 0;
}

.map-display__credit {
  position: absolute;
  right: 0.8em;
  bottom: 0.5em;
  font-size: 14px;
  opacity: 0.6;
}
```

- [ ] **Step 5: Draw the map in `DisplayLayout`, `DisplayScreen` and `PreviewPanel`**

`src/renderer/src/verse/DisplayLayout.tsx`: import `type DisplayMap` from `'../../../shared/maps'` and `MapDisplay` from `'./MapDisplay'`; add to `Props`:

```ts
  /** A map to show instead of the verses, or null. */
  map: DisplayMap | null
```

and change the component body to:

```tsx
export function DisplayLayout({ groups, styles, blank, strongs, map, versesRef }: Props) {
  const showBand = strongs !== null && !blank && !map && groups.length > 0
  const showLogo = blank || (!map && groups.length === 0)
  return (
    <div className="display-layout">
      <div className="display-layout__verses" ref={versesRef}>
        {showLogo ? (
          <DisplayLogo styles={styles} />
        ) : map ? (
          <MapDisplay key={map.id} map={map} styles={styles} />
        ) : (
          <VerseView groups={groups} styles={styles} blank={false} />
        )}
      </div>
      {showBand && strongs && <Band strongs={strongs} styles={styles} />}
    </div>
  )
}
```

(update its doc comment: "…the logo when there are none, or while blank; a map instead of the verses when one is sent.")

`src/renderer/src/display/DisplayScreen.tsx`: initial state `{ groups: [], blank: false, strongs: null, map: null }`, and pass `map={state.map}` to `DisplayLayout`.

`src/renderer/src/control/PreviewPanel.tsx`: import `type DisplayMap` from `'../../../shared/maps'`; add `map: DisplayMap | null` to `Props` (doc: "The map on the display, mirrored here."); destructure it; pass `map={map}` to `DisplayLayout`; add `map` to the dependency lists that contain `groups`.

`src/renderer/src/control/ControlScreen.tsx`: pass `map={presenting.shown.map}` to `PreviewPanel`.

- [ ] **Step 6: Run to see them pass**

Run: `npm test -- tests/shared/presenting.test.ts tests/renderer/MapDisplay.test.tsx tests/renderer/DisplayLayout.test.tsx tests/renderer/DisplayScreen.test.tsx` → PASS. Then `npm test` and `npm run typecheck` → all pass.

- [ ] **Step 7: Commit**

```bash
git add src/shared/types.ts src/shared/presenting.ts src/main/ipc.ts src/renderer/src/verse/MapDisplay.tsx src/renderer/src/verse/DisplayLayout.tsx src/renderer/src/verse/verse.css src/renderer/src/display/DisplayScreen.tsx src/renderer/src/control/PreviewPanel.tsx src/renderer/src/control/ControlScreen.tsx tests/shared/presenting.test.ts tests/renderer/MapDisplay.test.tsx tests/renderer/DisplayLayout.test.tsx tests/renderer/DisplayScreen.test.tsx
git commit -m "feat: the display and its small picture can show a map"
```

(Add any other file `npm run typecheck` made you touch for `map: null`.)

---

### Task 10: Present, Send and Follow with maps

**Files:**
- Modify: `src/renderer/src/control/usePresenting.ts`, `src/renderer/src/control/ControlScreen.tsx`, `src/renderer/src/control/PresentBar.tsx`
- Test: `tests/renderer/PresentingMaps.test.tsx`

**Interfaces:**
- Consumes: `mapTab`, `mapFront`, `maps` in `ControlScreen` (Task 8); `Shown.map`, `NOTHING_SHOWN` (Task 9); `toDisplayMap` (Task 1); `WHOLE_VIEW` (Task 2).
- Produces: `FOLLOW_MAP_MS = 100` exported from `usePresenting.ts`; `Presenting.showNow(shown: Shown): void`.

- [ ] **Step 1: Write the failing tests**

`tests/renderer/PresentingMaps.test.tsx`:

```tsx
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest'
import type { ControlApi } from '../../src/shared/api'
import type { DisplayState } from '../../src/shared/types'
import { ACTS_13, SAMPLE_MAPS, sizedResizeObserver } from '../helpers/fakeMaps'
import { settle } from '../helpers/renderHook'
import { all, button, click, closeStudyWindow, find, openStudyWindow, press, show } from '../helpers/studyWindow'

vi.mock('../../src/renderer/src/control/useSearch', () => {
  const state = { status: 'done', total: 0, hits: [], note: null, retry: () => {} }
  return { useSearch: () => state }
})

afterEach(closeStudyWindow)

type Api = Awaited<ReturnType<typeof openStudyWindow>>
const withMaps: Partial<ControlApi> = { getMapCatalog: async () => SAMPLE_MAPS }
const lastSent = (api: Api) => (api.present.mock.lastCall as unknown as [DisplayState])[0]
const bar = () => find('.present-bar__shown')!.textContent
const tab = (i: number) => all('.reading-tabs [role="tab"]')[i]
const mapItem = (title: string) => all('.maps__all .maps__item').find(b => b.textContent?.startsWith(title))
const viewer = () => find('.map-viewer')!

async function open(overrides: Partial<ControlApi> = {}) {
  const api = await openStudyWindow({ ...withMaps, ...overrides })
  // The map viewer measures itself as 800 x 600.
  Object.assign(globalThis, { ResizeObserver: sizedResizeObserver(800, 600) })
  return api
}

async function openMap(title: string) {
  await click(mapItem(title))
  await click(button('Open'))
}

async function drag() {
  await settle(() => viewer().dispatchEvent(new MouseEvent('pointerdown', { bubbles: true, clientX: 100, clientY: 100 })))
  await settle(() => viewer().dispatchEvent(new MouseEvent('pointermove', { bubbles: true, clientX: 160, clientY: 120 })))
  await settle(() => viewer().dispatchEvent(new MouseEvent('pointerup', { bubbles: true })))
}

describe('maps and the display', () => {
  it('with Follow off, nothing done with maps reaches the display', async () => {
    const api = await open()
    await show('jn 3:16')
    await click(button('Present ▶'))
    api.present.mockClear()
    await openMap('Acts 13')
    await click(button('Zoom in'))
    await drag()
    await click(tab(0))
    await click(tab(1))
    await press('Escape')
    await openMap("Paul's Journeys")
    await click(button('Close map'))
    expect(api.present).not.toHaveBeenCalled()
  })

  it('Send sends the map as it is seen when the map is in front, and the verses when the text is', async () => {
    const api = await open()
    await show('jn 3:16')
    await click(button('Present ▶'))
    await openMap('Acts 13')
    await click(button('Zoom in'))
    await click(button('Send to display'))
    const sent = lastSent(api)
    expect(sent).toMatchObject({ groups: [], strongs: null, blank: false, map: { id: ACTS_13.id, title: 'Acts 13', credit: ACTS_13.credit } })
    expect(sent.map!.view.w).toBeCloseTo(1 / 1.5)
    expect(bar()).toBe('Map: Acts 13')
    await click(tab(0))
    await click(button('Send to display'))
    expect(lastSent(api)).toMatchObject({ map: null, groups: [{ label: 'John 3:16' }] })
    expect(bar()).toBe('John 3:16')
  })

  it('Present starts with what is in front', async () => {
    const api = await open()
    await openMap('Acts 13')
    await click(button('Present ▶'))
    expect(lastSent(api).map).toMatchObject({ id: ACTS_13.id, view: { cx: 0.5, cy: 0.5, w: 1, h: 1 } })
  })

  it('Send is highlighted when the view differs from the display', async () => {
    await open()
    await openMap('Acts 13')
    await click(button('Present ▶'))
    const send = () => button('Send to display')!
    expect(send().className).not.toContain('btn--primary')
    await click(button('Zoom in'))
    expect(send().className).toContain('btn--primary')
  })

  it('with Follow on, the display follows the map at most every 100 ms, and the tab in front', async () => {
    const api = await open()
    await show('jn 3:16')
    await openMap('Acts 13')
    await click(button('Present ▶'))
    await click(find('.present-bar__follow input'))
    // Let the send made by ticking Follow age past the 100 ms limit.
    await settle(() => new Promise(r => setTimeout(r, 150)))
    api.present.mockClear()
    await click(button('Zoom in'))
    await click(button('Zoom in'))
    await click(button('Zoom in'))
    expect(api.present).toHaveBeenCalledTimes(1)
    await settle(() => new Promise(r => setTimeout(r, 150)))
    expect(api.present).toHaveBeenCalledTimes(2)
    expect(lastSent(api).map!.view.w).toBeCloseTo(1 / 1.5 ** 3)
    await click(tab(0))
    await settle(() => new Promise(r => setTimeout(r, 150)))
    expect(lastSent(api)).toMatchObject({ map: null, groups: [{ label: 'John 3:16' }] })
  })

  it('Show on display opens the map and sends it, and is offered only while presenting', async () => {
    const api = await open()
    await click(mapItem('Acts 13'))
    expect(button('Show on display')).toBeUndefined()
    await click(button('Present ▶'))
    await click(button('Show on display'))
    expect(lastSent(api).map).toMatchObject({ id: ACTS_13.id })
    expect(tab(1).getAttribute('aria-selected')).toBe('true')
  })

  it('disables scrolling and text size while a map is on the display; Blank keeps the map', async () => {
    const api = await open()
    await openMap('Acts 13')
    await click(button('Present ▶'))
    for (const title of ['Scroll the display up', 'Scroll the display down', 'Smaller text on the display', 'Bigger text on the display']) {
      expect(button(title)!.disabled).toBe(true)
    }
    await click(button('Blank'))
    expect(lastSent(api)).toMatchObject({ blank: true, map: { id: ACTS_13.id } })
    expect(bar()).toBe('Map: Acts 13 (blank)')
  })
})
```

- [ ] **Step 2: Run to see them fail**

Run: `npm test -- tests/renderer/PresentingMaps.test.tsx` → FAIL (the map never reaches `present`).

- [ ] **Step 3: Throttle Follow and add `showNow` in `usePresenting.ts`**

Add to the `Presenting` interface after `send(): void`:

```ts
  /** Shows something other than what is in front, at once (Show on display). */
  showNow(shown: Shown): void
```

After the `NOTHING_SHOWN` import line add the constant:

```ts
/** Follow sends map moves at most this often. */
export const FOLLOW_MAP_MS = 100
```

Replace the follow effect

```ts
  useEffect(() => {
    if (follow) put(next, live.current.blank)
  }, [follow, next.groups, next.strongs])
```

with:

```ts
  // Follow: verses go at once; a map being zoomed or dragged goes at most every FOLLOW_MAP_MS, ending with the latest view.
  const nextRef = useRef(next)
  nextRef.current = next
  const followRef = useRef(follow)
  followRef.current = follow
  const followTimer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const lastFollow = useRef(0)
  useEffect(() => {
    if (!follow || followTimer.current) return
    const go = () => {
      followTimer.current = null
      if (!followRef.current || !live.current.presenting) return
      lastFollow.current = Date.now()
      put(nextRef.current, live.current.blank)
    }
    const wait = nextRef.current.map ? lastFollow.current + FOLLOW_MAP_MS - Date.now() : 0
    if (wait > 0) followTimer.current = setTimeout(go, wait)
    else go()
  }, [follow, next.groups, next.strongs, next.map])
  useEffect(
    () => () => {
      if (followTimer.current) clearTimeout(followTimer.current)
    },
    [],
  )
```

and add to the returned object after `send`:

```ts
    showNow: shown => {
      if (live.current.presenting) put(shown, live.current.blank)
    },
```

- [ ] **Step 4: Send what is in front from `ControlScreen.tsx`**

Add imports:

```ts
import { NOTHING_SHOWN, type Shown } from '../../../shared/presenting'
import { toDisplayMap, type MapEntry } from '../../../shared/maps'
import { WHOLE_VIEW } from '../../../shared/mapView'
```

(merge `type MapEntry` with the existing maps import from Task 8.)

Replace the `usePresenting` call with:

```ts
  // What Send, Present and Follow use: the map when its tab is in front, otherwise the selected verses.
  const shownMap = useMemo(
    () => (mapFront && mapTab.entry ? toDisplayMap(mapTab.entry, mapTab.view) : null),
    [mapFront, mapTab.entry, mapTab.view],
  )
  const inFront = useMemo<Shown>(
    () =>
      shownMap
        ? { ...NOTHING_SHOWN, map: shownMap }
        : { passages: selection.passages, groups: selection.groups, strongs: shownStrongs, map: null },
    [shownMap, selection.passages, selection.groups, shownStrongs],
  )
  const presenting = usePresenting(inFront)
```

(The `useMapTab` lines from Task 8 must come before this; move them up if needed.)

Add after `toText`:

```ts
  // Show on display: opens the map and sends it in one step.
  const showMapNow = (id: string) => {
    const entry = maps?.find(m => m.id === id)
    if (!entry) return
    const view = mapTab.entry?.id === id ? mapTab.view : WHOLE_VIEW
    mapTab.open(id)
    presenting.showNow({ ...NOTHING_SHOWN, map: toDisplayMap(entry, view) })
  }
```

In the Maps section change `presenting={false}` to `presenting={presenting.presenting}` and `onShow={mapTab.open}` to `onShow={showMapNow}`. Change the Present button's title to `"Show the selected verses, or the open map, on the display"`.

- [ ] **Step 5: Disable verse-only controls in `PresentBar.tsx`**

After `const label = ...` add:

```ts
  // Scrolling and text size apply only to verses.
  const onMap = p.shown.map !== null
```

Add `disabled={onMap}` to the ▲, ▼, A− and A+ buttons. Change the Send button's title to `"Send what is in front of you to the display (Ctrl+Enter)"` and the Follow label's title to `"Send every change to the display at once"`.

- [ ] **Step 6: Run to see them pass**

Run: `npm test -- tests/renderer/PresentingMaps.test.tsx tests/renderer/Presenting.test.tsx tests/renderer/MapTab.test.tsx` → PASS. If an existing test in `Presenting.test.tsx` checks the old Send or Follow titles, update the expected text to the new titles. Then `npm test` and `npm run typecheck` → all pass.

- [ ] **Step 7: Commit**

```bash
git add src/renderer/src/control/usePresenting.ts src/renderer/src/control/ControlScreen.tsx src/renderer/src/control/PresentBar.tsx tests/renderer/PresentingMaps.test.tsx tests/renderer/Presenting.test.tsx
git commit -m "feat: Present, Send and Follow show the map when it is in front"
```

---

### Task 11: Help, README, and the real-app check

**Files:**
- Modify: `src/renderer/src/control/HelpPanel.tsx`, `README.md`
- Test: `tests/renderer/HelpPanel.test.tsx`

**Interfaces:**
- Consumes: everything above.

- [ ] **Step 1: Write the failing test**

Append to `tests/renderer/HelpPanel.test.tsx`, inside `describe('HelpPanel', ...)`:

```ts
  it('explains maps and where their terms are', () => {
    const out = renderToStaticMarkup(<HelpPanel version="1.2.3" onClose={() => {}} />)
    for (const text of ['<h3>Maps</h3>', 'For', '<strong>Open</strong>', '<strong>Show on display</strong>', 'MAPS-LICENSE.txt', 'Biblica', '1915']) {
      expect(out).toContain(text)
    }
  })
```

- [ ] **Step 2: Run to see it fail**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx` → FAIL.

- [ ] **Step 3: Write the Help section**

In `HelpPanel.tsx`, add after the copyright paragraph's "The King James Version text is in the public domain." the sentence ` The maps have their own terms: see MAPS-LICENSE.txt.`

Add this section after the "Strong's" section (or, if there is none by that name, just before the "Presenting" section):

```tsx
        <h3>Maps</h3>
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
        </ul>
        <p className="muted">
          The Biblica maps are © 2019 Biblica, Inc., under CC BY-SA 4.0. The maps from G. A. Smith&apos;s atlas (1915) are in
          the public domain. See MAPS-LICENSE.txt.
        </p>
```

In `README.md`, add a feature bullet next to the Strong's one:

```md
- **Maps**: 81 Bible maps (Biblica Open Bible Maps and G. A. Smith's 1915 atlas). The maps for the chapter you are reading are listed first; open one in a tab, zoom and drag, and send it to the display. See `MAPS-LICENSE.txt` for their terms. To rebuild the map pictures: `npm run import-maps`.
```

- [ ] **Step 4: Run to see it pass, then everything**

Run: `npm test -- tests/renderer/HelpPanel.test.tsx` → PASS. Then `npm test`, `npm run typecheck`, `npm run check-maps` → all pass.

- [ ] **Step 5: Commit**

```bash
git add src/renderer/src/control/HelpPanel.tsx README.md tests/renderer/HelpPanel.test.tsx
git commit -m "docs: explain maps in Help and the README"
```

- [ ] **Step 6: Check the packaged app has the maps (no window opened)**

Run: `npm run build && npx electron-builder --win --dir`
Then check: `ls release/win-unpacked/resources/maps/*.jpg | wc -l` → `81`; `release/win-unpacked/resources/maps/catalog.json` and `release/win-unpacked/resources/MAPS-LICENSE.txt` exist.

- [ ] **Step 7: The real-app check, with the user watching**

This step is done by the controller, not a subagent. Ask the user first, and run the app only after they agree, on a copy of their settings, in a window they can see. With them watching:
1. Open Acts 13: the Maps section lists "Acts 13" and "Paul's Journeys" under "For Acts 13".
2. Open "Acts 13": the map is sharp, the wheel zooms toward the pointer, dragging moves it, the credit line shows.
3. Press Esc: the text returns; click the map tab: the map returns at the same zoom.
4. Present on the second monitor, zoom into one area, Send: the display shows that area filling the screen, with the credit in the corner.
5. Follow on: dragging moves the display smoothly; switching to the chapter tab shows the verses.
6. Blank shows the logo; Unblank brings the map back. ▲ ▼ A− A+ are greyed out.
7. Close and reopen the app: the map tab and its zoom are remembered.

Record what was seen in the final report. Fix anything found through the normal task loop.
