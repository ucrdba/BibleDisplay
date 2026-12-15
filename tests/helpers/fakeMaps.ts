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
