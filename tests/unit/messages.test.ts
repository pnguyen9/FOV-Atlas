// @vitest-environment jsdom
import { describe, expect, expectTypeOf, it } from 'vitest'
import { h } from 'vue'
import { mount } from '@vue/test-utils'
import { messages } from '../../src/i18n/generated/en'
import { wordsFor, type Messages } from '../../src/i18n/messages'
import { provideMessages, useMessages } from '../../src/i18n/useMessages'
import type { HighestBasis, HighestKind } from '../../src/components/radar/radarSeries'
import type { AnswerMode } from '../../src/lib/answerTargets'
import type { CornerMaskReport } from '../../src/lib/ceiling'
import type { CompareColumnId } from '../../src/lib/compareColumnIds'
import type { EyeChoice, EyeMode, FilterChoices } from '../../src/lib/fovStats'
import type { CompareView, PageName } from '../../src/lib/hashRoute'
import type { ShownValuesProblem, StepIndex } from '../../src/lib/measureDraft'
import type { RenderedValueName } from '../../src/lib/renderedAverage'
import type { SceneName } from '../../src/lib/scene'
import type { Ceiling, Direction, Eye } from '../../src/lib/submission'
import type { HeadsetText, MeasureFailure } from '../../src/lib/webxrMeasure'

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
        provideMessages(messages)
        return () => h(reader)
      },
    })
    expect(seen).toBe(messages)
  })

  it('throws when nothing provides them', () => {
    expect(() => mount(readerOf(useMessages))).toThrow('No messages were provided')
  })
})

describe('Messages', () => {
  // A record the pages index by a library code has exactly the code's keys: a key missing from
  // or added to messages/en.json fails the typecheck here.
  it('words every code of the unions the pages index by', () => {
    expectTypeOf<keyof Messages['navigation']>().toEqualTypeOf<PageName>()
    expectTypeOf<keyof Messages['addMeasure']['stepNames']>().toEqualTypeOf<StepIndex>()
    expectTypeOf<keyof Messages['addMeasure']['values']>().toEqualTypeOf<ShownValuesProblem>()
    expectTypeOf<keyof Messages['ceiling']['source']>().toEqualTypeOf<Ceiling['source']>()
    expectTypeOf<keyof Messages['ceiling']['cornerMask']>().toEqualTypeOf<CornerMaskReport>()
    expectTypeOf<keyof Messages['renderedAverage']['valueLabels']>().toEqualTypeOf<RenderedValueName>()
    expectTypeOf<keyof Messages['radar']['sceneNames']>().toEqualTypeOf<SceneName>()
    expectTypeOf<keyof Messages['radar']['directionNames']>().toEqualTypeOf<Direction>()
    expectTypeOf<keyof Messages['measure']['failures']>().toEqualTypeOf<MeasureFailure>()
    expectTypeOf<keyof Messages['measure']['ready']>().toEqualTypeOf<AnswerMode>()
    expectTypeOf<keyof Messages['measure']['answerModes']>().toEqualTypeOf<AnswerMode>()
    expectTypeOf<keyof Messages['measure']['renderedEyeNames']>().toEqualTypeOf<Eye>()
    expectTypeOf<keyof Messages['measure']['leftOutDirectionNames']>().toEqualTypeOf<Direction>()
    expectTypeOf<keyof Messages['headset']>().toEqualTypeOf<keyof HeadsetText>()
    expectTypeOf<Parameters<Messages['measure']['directionsDoneForEye']>[0]['eye']>().toEqualTypeOf<Eye>()
    expectTypeOf<keyof Messages['radar']['spokeNames']>().toEqualTypeOf<Direction>()
    expectTypeOf<keyof Messages['radar']['eyeLetters']>().toEqualTypeOf<Eye>()
    expectTypeOf<keyof Messages['radar']['eyeWords']>().toEqualTypeOf<EyeMode>()
    expectTypeOf<keyof Messages['radar']['eyeChoices']>().toEqualTypeOf<EyeChoice>()
    expectTypeOf<Parameters<Messages['radar']['series']['measureOutline']>[0]['source']>().toEqualTypeOf<Ceiling['source']>()
    expectTypeOf<keyof Messages['filters']['groups']>().toEqualTypeOf<keyof FilterChoices>()
    expectTypeOf<keyof Messages['compare']['views']>().toEqualTypeOf<CompareView>()
    expectTypeOf<keyof Messages['compare']['columnLabels']>().toEqualTypeOf<CompareColumnId>()
    expectTypeOf<keyof Messages['compare']['columnTitles']>().toEqualTypeOf<CompareColumnId>()
    expectTypeOf<Parameters<Messages['compare']['series']['highestLabel']>[0]['kind']>().toEqualTypeOf<HighestKind>()
    expectTypeOf<Parameters<Messages['compare']['series']['highestSee']>[0]['kind']>().toEqualTypeOf<HighestKind>()
    expectTypeOf<Parameters<Messages['measureList']['highest']['hint']>[0]['kind']>().toEqualTypeOf<HighestKind>()
    expectTypeOf<Parameters<Messages['measureList']['highest']['hint']>[0]['basis']>().toEqualTypeOf<HighestBasis>()
  })
})

describe('the English messages', () => {
  it('says how far apart units of a model are', () => {
    expect(messages.renderedAverage.unitDifference({ degrees: '10.0°' })).toBe('Headsets of this model differ by up to 10.0°')
  })

  it('puts the limits into the form’s sentences', () => {
    expect(messages.addMeasure.headsetName.tooLong({ maximumLength: 80 })).toBe('Keep the name to 80 characters at most.')
    expect(messages.addMeasure.setup.tooLong({ maximumLength: 200 })).toBe('Keep it to 200 characters at most.')
    expect(messages.addMeasure.setup.ipdOutOfRange({ minimum: 45, maximum: 85 })).toBe('Between 45 and 85 mm, with at most one decimal, or leave it empty.')
  })

  it('counts the directions measured, with the eye being measured once there is one', () => {
    expect(messages.measure.directionsDone({ done: 16, total: 16 })).toBe('16 of 16 directions done.')
    expect(messages.measure.directionsDoneForEye({ done: 3, total: 16, eye: 'right' })).toBe('3 of 16 directions done. Now the right eye.')
    expect(messages.measure.directionsDoneForEye({ done: 0, total: 8, eye: 'left' })).toBe('0 of 8 directions done. Now the left eye.')
  })

  it('counts the measures passing the filters, in the singular for one', () => {
    expect(messages.filters.matchCount({ matching: 1, total: 1, tool: 'WIMFOV' })).toBe('1 of 1 WIMFOV measure matches')
    expect(messages.filters.matchCount({ matching: 0, total: 2, tool: 'WIMFOV' })).toBe('0 of 2 WIMFOV measures match')
  })

  it('estimates how long a choice of directions takes', () => {
    expect(messages.measure.directionChoice({ directionsPerEye: 8, minutes: 2 })).toBe('8 directions per eye (about 2 minutes)')
  })
})

describe('wordsFor', () => {
  it('reads a record’s own words, never the prototype’s', () => {
    expect(wordsFor(messages.radar.sceneNames, 'room')).toBe('Living room')
    expect(wordsFor<string>({ room: 'Living room' }, 'toString')).toBe('toString')
  })
})
