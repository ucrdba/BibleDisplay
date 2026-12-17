import { describe, expect, it } from 'vitest'
import type { Lesson } from '../../src/shared/lesson'
import { findMap, stepLabel, stepProblem, withCatalogTitles } from '../../src/shared/lessonCheck'
import { fakeIndex } from '../helpers/fakeIndex'
import { EXODUS, SAMPLE_MAPS } from '../helpers/fakeMaps'

describe('findMap', () => {
  it('matches a title ignoring capitals and repeated spaces', () => {
    expect(findMap('  the exodus   and conquest of CANAAN ', SAMPLE_MAPS)).toBe(EXODUS)
    expect(findMap('The Exodus Route', SAMPLE_MAPS)).toBeNull()
  })

  it('treats a hyphen, an en dash and an em dash alike, as chatbots swap them', () => {
    const ACTS_9 = { ...EXODUS, id: 'acts-9-11', title: 'Acts 9\u201311' }
    const maps = [...SAMPLE_MAPS, ACTS_9]
    for (const name of ['Acts 9-11', 'Acts 9\u201311', 'Acts 9\u201411', 'acts 9 - 11']) expect(findMap(name, maps)).toBe(ACTS_9)
    expect(findMap('Acts 911', maps)).toBeNull()
  })
})

describe('stepProblem', () => {
  it('is null for a good passage and a known map', () => {
    expect(stepProblem({ kind: 'passage', text: 'jn 3:16', note: '' }, fakeIndex, SAMPLE_MAPS)).toBeNull()
    expect(stepProblem({ kind: 'map', name: EXODUS.title, view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBeNull()
  })

  it("gives the verse box's own message for a bad passage", () => {
    const problem = stepProblem({ kind: 'passage', text: 'jn 3:99', note: '' }, fakeIndex, SAMPLE_MAPS)
    expect(problem).toMatch(/\S/)
  })

  it('names a map that is not found', () => {
    expect(stepProblem({ kind: 'map', name: 'The Exodus Route', view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBe(
      'Map not found: "The Exodus Route"',
    )
  })
})

describe('stepLabel', () => {
  it('names a passage as the reading pane does, and a map by its catalog title', () => {
    expect(stepLabel({ kind: 'passage', text: 'jn 3:16-18', note: '' }, fakeIndex, SAMPLE_MAPS)).toBe('John 3:16-18')
    expect(stepLabel({ kind: 'map', name: 'the exodus and conquest of canaan', view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBe(
      EXODUS.title,
    )
  })

  it('falls back to the text as written', () => {
    expect(stepLabel({ kind: 'passage', text: 'jn 3:99', note: '' }, fakeIndex, SAMPLE_MAPS)).toBe('jn 3:99')
    expect(stepLabel({ kind: 'passage', text: 'jn 3:16', note: '' }, null, SAMPLE_MAPS)).toBe('jn 3:16')
    expect(stepLabel({ kind: 'map', name: 'Nowhere', view: null, note: '' }, fakeIndex, SAMPLE_MAPS)).toBe('Nowhere')
  })
})

describe('withCatalogTitles', () => {
  it('writes found maps under their catalog title and leaves the rest', () => {
    const lesson: Lesson = {
      title: 'T',
      opening: '',
      steps: [
        { kind: 'map', name: 'the exodus and conquest of canaan', view: null, note: 'n' },
        { kind: 'map', name: 'Nowhere', view: null, note: '' },
        { kind: 'passage', text: 'jn 3:16', note: '' },
      ],
    }
    expect(withCatalogTitles(lesson, SAMPLE_MAPS).steps).toEqual([
      { kind: 'map', name: EXODUS.title, view: null, note: 'n' },
      { kind: 'map', name: 'Nowhere', view: null, note: '' },
      { kind: 'passage', text: 'jn 3:16', note: '' },
    ])
  })
})
