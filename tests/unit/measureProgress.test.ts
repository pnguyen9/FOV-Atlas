import { describe, expect, it } from 'vitest'
import type { AnswerMode } from '../../src/lib/answerTargets'
import { noPressSeconds, startFlow, type FlowState } from '../../src/lib/measureFlow'
import { createProgressReporter, type MeasureUpdate } from '../../src/lib/measureProgress'
import { answerProbe, measureSteps, startMeasure } from '../../src/lib/measureSession'
import { readRenderedViews } from '../../src/lib/renderedViews'
import { readingsOf, straightHeadset } from './xrFixtures'

function flowIn(mode: AnswerMode): FlowState {
    const read = readRenderedViews(readingsOf(straightHeadset))

    if (!read.ok) throw new Error(read.error)
    return startFlow(startMeasure(measureSteps('principal', read)), mode)
}

function reporting() {
    const updates: MeasureUpdate[] = []
    const report = createProgressReporter((update) => updates.push(update))

    return { updates, report }
}

describe('createProgressReporter', () => {
    it('reports the first flow, with no eye before the questions', () => {
        const { updates, report } = reporting()

        report(flowIn('controller'))
        expect(updates).toEqual([{ stage: 'ready', mode: 'controller', done: 0, total: 16, eye: null, noPressArrived: false }])
    })

    it('reports the eye being measured once asking', () => {
        const { updates, report } = reporting()

        report({ ...flowIn('head'), stage: 'asking' })
        expect(updates.at(-1)?.eye).toBe('left')
    })

    it('reports nothing for a frame that changes nothing shown', () => {
        const { updates, report } = reporting()
        const ready = flowIn('controller')

        report(ready)
        report(ready)
        report({ ...ready, waitedSeconds: 1 })
        expect(updates).toHaveLength(1)
    })

    it.each([
        ['an answer', (flow: FlowState): FlowState => ({ ...flow, progress: answerProbe(flow.progress, true) })],
        ['a change of stage', (flow: FlowState): FlowState => ({ ...flow, stage: 'asking' })],
        ['a change of mode', (flow: FlowState): FlowState => ({ ...flow, mode: 'head' })],
        ['the hint that no trigger pull arrives', (flow: FlowState): FlowState => ({ ...flow, waitedSeconds: noPressSeconds })],
    ])('reports %s', (_, change) => {
        const { updates, report } = reporting()
        const ready = flowIn('controller')

        report(ready)
        const changed = change(ready)

        report(changed)
        report(changed)
        expect(updates).toHaveLength(2)
    })

    it('reports the hint, and its going away', () => {
        const { updates, report } = reporting()
        const waiting = { ...flowIn('controller'), waitedSeconds: noPressSeconds }

        report(waiting)
        report({ ...waiting, pressArrived: true })
        expect(updates.map((update) => update.noPressArrived)).toEqual([true, false])
    })
})
