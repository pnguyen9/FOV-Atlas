// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { en } from '../../src/i18n/en'
import { wordsFor, type Messages } from '../../src/i18n/messages'
import { provideMessages, useMessages } from '../../src/i18n/useMessages'
import { directions } from '../../src/lib/submission'

const readerOf = (read: () => void) => ({
  setup: () => {
    read()
    return () => null
  },
})

describe('useMessages', () => {
  it('reads the messages the app root provides', () => {
    let seen: Messages | undefined
    const reader = readerOf(() => {
      seen = useMessages()
    })
    mount({
      setup: () => {
        provideMessages(en)
        return () => h(reader)
      },
    })
    expect(seen).toBe(en)
  })

  it('throws when nothing provides them', () => {
    expect(() => mount(readerOf(useMessages))).toThrow('No messages were provided')
  })
})

describe('en', () => {
  it('names a dot’s direction and angle, and the eye of a one-eye angle', () => {
    expect(en.radar.dotLabel('left', 52)).toBe('Left: 52.0°')
    expect(en.radar.dotLabel('down-left', 47.25, 'right')).toBe('Down-left: 47.3°, right eye only')
  })

  it.each(directions)('names %s with its code, capitalised', (direction) => {
    expect(wordsFor(en.radar.directionNames, direction)).toBe(`${direction.charAt(0).toUpperCase()}${direction.slice(1)}`)
  })

  it('says how far apart units of a model are', () => {
    expect(en.renderedAverage.unitDifference(10)).toBe('Headsets of this model differ by up to 10.0°')
  })

  it('puts the limits into the form’s sentences', () => {
    expect(en.addMeasure.headsetName.tooLong(80)).toBe('Keep the name to 80 characters at most.')
    expect(en.addMeasure.setup.tooLong(200)).toBe('Keep it to 200 characters at most.')
    expect(en.addMeasure.setup.ipdOutOfRange(45, 85)).toBe('Between 45 and 85 mm, with at most one decimal, or leave it empty.')
  })

  it('counts the directions measured, with the eye being measured once there is one', () => {
    expect(en.measure.directionsDone({ done: 16, total: 16 })).toBe('16 of 16 directions done.')
    expect(en.measure.directionsDoneForEye({ done: 3, total: 16, eye: 'right' })).toBe('3 of 16 directions done. Now the right eye.')
  })

  it('lists the directions a measure left out', () => {
    const directions = [
      { eye: 'left', direction: 'up-left' },
      { eye: 'right', direction: 'down-down-right' },
    ] as const
    expect(en.measure.leftOut({ directions })).toBe(
      'Left out of the measure, because the answers there kept changing: left eye, up-left; right eye, down-down-right. Those directions are optional.',
    )
  })
})

describe('wordsFor', () => {
  it('reads a record’s own words, never the prototype’s', () => {
    expect(wordsFor(en.radar.sceneNames, 'room')).toBe('Living room')
    expect(wordsFor<string>({ room: 'Living room' }, 'toString')).toBe('toString')
  })
})
