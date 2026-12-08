import { describe, expect, it } from 'vitest'
import { messages } from '../../src/i18n/generated/en'
import { aroundValue, dotLabel, headsetLines, leftOutSentence, unitDifferenceSentence } from '../../src/i18n/sentences'
import { directions } from '../../src/lib/submission'

describe('dotLabel', () => {
  it('names a dot’s direction and angle, and the eye of a one-eye angle', () => {
    expect(dotLabel(messages.radar, 'left', 52)).toBe('Left: 52.0°')
    expect(dotLabel(messages.radar, 'down-left', 47.25, 'right')).toBe('Down-left: 47.3°, right eye only')
    expect(dotLabel(messages.radar, 'up', 40, 'left')).toBe('Up: 40.0°, left eye only')
  })

  it.each(directions)('names %s with its code, capitalised', (direction) => {
    expect(dotLabel(messages.radar, direction, 0)).toBe(`${direction.charAt(0).toUpperCase()}${direction.slice(1)}: 0.0°`)
  })
})

describe('leftOutSentence', () => {
  it('lists the directions a measure left out', () => {
    const unsettled = [
      { eye: 'left', direction: 'up-left' },
      { eye: 'right', direction: 'down-down-right' },
    ] as const
    expect(leftOutSentence(messages.measure, unsettled)).toBe(
      'Left out of the measure, because the answers there kept changing: left eye, up-left; right eye, down-down-right. Those directions are optional.',
    )
  })

  it.each(directions)('names %s in lower case', (direction) => {
    expect(leftOutSentence(messages.measure, [{ eye: 'left', direction }])).toContain(`: left eye, ${direction}.`)
  })
})

describe('unitDifferenceSentence', () => {
  it('words how far apart a model’s units draw, in degrees to one decimal', () => {
    expect(unitDifferenceSentence(messages.renderedAverage, 10)).toBe('Headsets of this model differ by up to 10.0°')
    expect(unitDifferenceSentence(messages.renderedAverage, 3.25)).toBe('Headsets of this model differ by up to 3.3°')
  })
})

describe('headsetLines', () => {
  it('splits each headset message at its line breaks', () => {
    expect(headsetLines(messages.headset)).toEqual({
      head: ['To start, look at the triangle below', 'and hold until its ring fills.'],
      controller: ['To start, point at the triangle below', 'and pull the trigger.'],
      'no-press': ['No trigger pull has reached this page.', 'To answer with your head instead,', 'look at the downward arrow below the dot and hold.'],
    })
  })
})

describe('aroundValue', () => {
  it('gives the words on either side of a value, for an element the template puts there', () => {
    expect(aroundValue((link) => messages.notFound.text({ link }))).toEqual({ before: 'There is no page at this address. ', after: '.' })
    expect(aroundValue((count) => messages.compare.selected({ count, names: 'Beyond, Quest 3' }))).toEqual({ before: '', after: ' selected: Beyond, Quest 3' })
  })

  it('keeps the whole message before the value when a language leaves the value out', () => {
    expect(aroundValue(() => 'No value here')).toEqual({ before: 'No value here', after: '' })
  })
})
