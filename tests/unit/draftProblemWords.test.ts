import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import type { SetupProblem } from '../../src/lib/measureDraft'
import { headsetNameProblemWords, setupProblemsWords, valuesProblemWords } from '../../src/pages/addMeasure/draftProblemWords'

const words = messages.addMeasure

describe('valuesProblemWords', () => {
  it('stays quiet while a field is not filled in', () => {
    expect(valuesProblemWords(words, 'empty')).toBeNull()
    expect(valuesProblemWords(words, 'no-tool')).toBeNull()
  })

  it('warns about an edit link and explains why', () => {
    expect(valuesProblemWords(words, 'wimfov-edit-link')).toContain('change or delete')
  })
})

describe('headsetNameProblemWords', () => {
  it('says nothing without a problem', () => {
    expect(headsetNameProblemWords(words, null)).toBeNull()
  })

  it('words a name too long or not plain text', () => {
    expect(headsetNameProblemWords(words, { kind: 'too-long', maximumLength: 80 })).toContain('80 characters')
    expect(headsetNameProblemWords(words, { kind: 'not-plain-text' })).toContain('plain text')
  })
})

describe('setupProblemsWords', () => {
  it.each<[SetupProblem, string]>([
    [{ kind: 'too-long', maximumLength: 200 }, '200 characters'],
    [{ kind: 'not-plain-text' }, 'plain text'],
    [{ kind: 'heading-line' }, 'cannot start with #'],
    [{ kind: 'ipd-out-of-range', minimum: 45, maximum: 85 }, 'Between 45 and 85'],
  ])('words %j', (problem, expected) => {
    expect(setupProblemsWords(words, { note: problem }).note).toContain(expected)
  })

  it('keeps the fields without a problem out', () => {
    expect(setupProblemsWords(words, {})).toEqual({})
  })
})
