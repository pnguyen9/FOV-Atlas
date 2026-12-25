// @vitest-environment jsdom
import { describe, expect, expectTypeOf, it } from 'vitest'
import { messages } from './allMessages'
import { wordsFor, type Messages } from '../../src/i18n/messages'
import type { AnswerMode } from '../../src/lib/answerTargets'
import type { CornerMaskReport } from '../../src/lib/ceiling'
import type { CompareColumnId } from '../../src/lib/compareColumnIds'
import type { EyeChoice, EyeMode, FilterChoices } from '../../src/lib/fovStats'
import type { CompareView, PageName } from '../../src/lib/hashRoute'
import type { ImportTool, ShownValuesProblem, StepIndex, WimfovInput } from '../../src/lib/measureDraft'
import type { HighestBasis, HighestKind } from '../../src/lib/measureRanking'
import type { RenderedValueName } from '../../src/lib/renderedAverage'
import type { SceneName } from '../../src/lib/scene'
import type { Tuning } from '../../src/lib/storeSchema'
import type { Ceiling, CornerMask, Direction, Eye, EyeDepth, Gaze, NoseBridge, recordedBackgrounds, SubmissionError } from '../../src/lib/submission'
import type { HeadsetText } from '../../src/lib/measureDrawer'
import type { MeasureFailure } from '../../src/lib/webxrMeasure'
import type { SavedMeasureError } from '../../src/pages/addMeasure/savedMeasureWords'
import type { RenderedRow } from '../../src/pages/measure/useMeasureRun'
import type { MeasureListColumnId, SizeColumnId, VrhpColumnId } from '../../src/pages/columns'
import type { ListedFigure } from '../../src/pages/headset/listedFigures'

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
        expectTypeOf<keyof Messages['measure']['results']['columns']>().toEqualTypeOf<keyof RenderedRow>()
        expectTypeOf<keyof Messages['measure']['results']['cornerMaskStates']>().toEqualTypeOf<CornerMask>()
        expectTypeOf<keyof Messages['headset']>().toEqualTypeOf<keyof HeadsetText>()
        expectTypeOf<Parameters<Messages['measure']['directionsDoneForEye']>[0]['eye']>().toEqualTypeOf<Eye>()
        expectTypeOf<keyof Messages['directions']['short']>().toEqualTypeOf<Direction>()
        expectTypeOf<keyof Messages['radar']['eyeLetters']>().toEqualTypeOf<Eye>()
        expectTypeOf<keyof Messages['radar']['eyeWords']>().toEqualTypeOf<EyeMode>()
        expectTypeOf<keyof Messages['radar']['eyeChoices']>().toEqualTypeOf<EyeChoice>()
        expectTypeOf<keyof Messages['radar']['shapeFigures']['labels']>().toEqualTypeOf<SizeColumnId>()
        expectTypeOf<Parameters<Messages['radar']['series']['measureOutline']>[0]['source']>().toEqualTypeOf<Ceiling['source']>()
        expectTypeOf<keyof FilterChoices>().toExtend<keyof Messages['measureLabels']['attributes']>()
        expectTypeOf<keyof Messages['compare']['views']>().toEqualTypeOf<CompareView>()
        expectTypeOf<keyof Messages['compare']['columnLabels']>().toEqualTypeOf<CompareColumnId>()
        expectTypeOf<keyof Messages['compare']['columnTitles']>().toEqualTypeOf<CompareColumnId>()
        expectTypeOf<keyof Messages['compare']['vrhpColumns']>().toEqualTypeOf<VrhpColumnId>()
        expectTypeOf<keyof Messages['measureList']['figureLabels']>().toEqualTypeOf<MeasureListColumnId>()
        expectTypeOf<keyof Messages['measureList']['figureTitles']>().toEqualTypeOf<MeasureListColumnId>()
        expectTypeOf<Parameters<Messages['compare']['series']['highestLabel']>[0]['kind']>().toEqualTypeOf<HighestKind>()
        expectTypeOf<Parameters<Messages['compare']['series']['highestSee']>[0]['kind']>().toEqualTypeOf<HighestKind>()
        expectTypeOf<Parameters<Messages['measureList']['highest']['hint']>[0]['kind']>().toEqualTypeOf<HighestKind>()
        expectTypeOf<Parameters<Messages['measureList']['highest']['hint']>[0]['basis']>().toEqualTypeOf<HighestBasis>()
        expectTypeOf<keyof Messages['measureLabels']['eyeDepths']>().toEqualTypeOf<EyeDepth>()
        expectTypeOf<keyof Messages['measureLabels']['eyeDepthHints']>().toEqualTypeOf<EyeDepth>()
        expectTypeOf<keyof Messages['measureLabels']['noseBridges']>().toEqualTypeOf<NoseBridge>()
        expectTypeOf<keyof Messages['measureLabels']['noseBridgeHints']>().toEqualTypeOf<NoseBridge>()
        expectTypeOf<keyof Messages['measureLabels']['tunings']>().toEqualTypeOf<Tuning>()
        expectTypeOf<keyof Messages['measureLabels']['gazes']>().toEqualTypeOf<Gaze>()
        expectTypeOf<keyof Messages['measureLabels']['backgrounds']>().toEqualTypeOf<(typeof recordedBackgrounds)[number]>()
        expectTypeOf<keyof Messages['directionStats']['figureNames']>().toEqualTypeOf<ListedFigure>()
        expectTypeOf<keyof Messages['addMeasure']['toolStep']['descriptions']>().toEqualTypeOf<ImportTool>()
        expectTypeOf<keyof Messages['addMeasure']['valuesStep']['vrhp']['eyes']>().toEqualTypeOf<Eye>()
        expectTypeOf<keyof Messages['addMeasure']['valuesStep']['wimfov']['inputs']>().toEqualTypeOf<WimfovInput>()
        expectTypeOf<keyof Messages['addMeasure']['setupStep']['gazes']>().toEqualTypeOf<Gaze>()
        expectTypeOf<keyof Messages['addMeasure']['saved']['reasons']>().toEqualTypeOf<Exclude<SavedMeasureError, SubmissionError>>()
        expectTypeOf<Parameters<Messages['addMeasure']['keep']['copied']>[0]['what']>().toEqualTypeOf<'link' | 'text'>()
    })
})

describe('the English messages', () => {
    it('says how far apart units of a model are', () => {
        expect(messages.renderedAverage.unitDifference({ degrees: '10.0°' }))
            .toBe("Headsets of this model differ by up to 10.0°: they don't all draw the same picture.")
    })

    it("puts the limits into the form's sentences", () => {
        expect(messages.addMeasure.headsetName.tooLong({ maximumLength: 80 })).toBe('Keep the name to 80 characters at most.')
        expect(messages.addMeasure.setup.tooLong({ maximumLength: 200 })).toBe('Keep it to 200 characters at most.')
        expect(messages.addMeasure.setup.ipdOutOfRange({ minimum: 45, maximum: 85 }))
            .toBe('Enter a value between 45 and 85 mm, with one decimal place at most, or leave it empty.')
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

    it("counts the measures behind a model's average outline, in the singular for one", () => {
        expect(messages.radar.series.modelAverage({ name: 'Valve Index', count: 1 })).toBe('Valve Index: model average over 1 FOV Atlas measure')
        expect(messages.radar.series.modelAverage({ name: 'Valve Index', count: 3 })).toBe('Valve Index: model average over 3 FOV Atlas measures')
    })

    it('formats every count as a number of the language', () => {
        expect(messages.radar.series.mean({ name: 'Everyone', count: 1200 })).toBe('Everyone · mean (n=1,200)')
        expect(messages.compare.table.slotLimit({ count: 8 })).toBe('The radar shows up to 8 headsets and measures at once.')
        expect(messages.filters.matchCount({ matching: '3', total: 1200, tool: 'WIMFOV' })).toBe('3 of 1,200 WIMFOV measures match')
        expect(messages.formatCount(1200)).toBe('1,200')
    })

    it("words the highest button's hint", () => {
        expect(messages.measureList.highest.hint({ kind: 'largest', basis: 'area' }))
            .toBe('Ticks only the largest measure, judged by the area either eye sees.')
        expect(messages.measureList.highest.hint({ kind: 'widest', basis: 'pictureWidth' }))
            .toBe('Ticks only the widest measure, judged by the width of one eye.')
    })

    it('estimates how long a choice of directions takes', () => {
        expect(messages.measure.directionChoice({ directionsPerEye: 8, minutes: 2 })).toBe('8 directions per eye (about 2 minutes)')
    })
})

describe('the written English', () => {
    const texts = import.meta.glob<string>(['../../messages/*.json', '../../src/lib/actionComments.ts'], { query: '?raw', import: 'default', eager: true })

    it.each(Object.entries(texts))('writes apostrophes straight in %s', (_file, text) => {
        expect(text).not.toContain('\u2019')
    })
})

describe('wordsFor', () => {
    it("reads a record's own words, never the prototype's", () => {
        expect(wordsFor(messages.radar.sceneNames, 'room')).toBe('Living room')
        expect(wordsFor<string>({ room: 'Living room' }, 'toString')).toBe('toString')
    })
})
