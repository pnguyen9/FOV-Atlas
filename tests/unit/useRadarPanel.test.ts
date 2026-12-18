import { afterEach, describe, expect, it } from 'vitest'
import { ref, type EffectScope } from 'vue'
import { messages } from '../../src/i18n/generated/en'
import { measureSeries, type RadarSeries } from '../../src/components/radar/radarSeries'
import { useRadarPanel, type RadarPanel } from '../../src/components/radar/useRadarPanel'
import type { Tool } from '../../src/lib/submission'
import { atlasBeyond, atlasIndex } from './siteFixtures'
import { freshVisitState, providedPageBrowser, runInVisit, type VisitState } from './visitState'

const words = messages.radar.series
const single = measureSeries({
    words,
    key: '7',
    label: 'someone · issue #7',
    name: 'someone #7',
    colour: 1,
    seeText: 'it',
    submission: atlasBeyond,
})
const own = measureSeries({
    words,
    key: '-1',
    label: 'you',
    name: 'you',
    colour: 2,
    dashed: true,
    seeText: 'your measure',
    submission: atlasIndex,
})
const differing: RadarSeries = { ...single, key: 'g', renderedNote: 'Beyond: model average', unitDifference: 4 }

let scopes: EffectScope[] = []

afterEach(() => {
    for (const scope of scopes) scope.stop()
    scopes = []
})

interface Started {
    readonly panel: RadarPanel
    readonly visit: VisitState
    readonly series: { value: readonly RadarSeries[] }
    readonly tool: { value: Tool }
    /** The page-wide key listeners the panel holds. */
    readonly keyListeners: Set<(event: KeyboardEvent) => void>
    readonly scope: EffectScope
}

function startPanel(initialSeries: readonly RadarSeries[] = [single, own]): Started {
    const keyListeners = new Set<(event: KeyboardEvent) => void>()
    const fresh = freshVisitState()
    const onKeyDown = (listener: (event: KeyboardEvent) => void): (() => void) => {
        keyListeners.add(listener)
        return () => keyListeners.delete(listener)
    }
    const visit = { ...fresh, provide: { ...fresh.provide, ...providedPageBrowser({ onKeyDown }) } }
    const series = ref<readonly RadarSeries[]>(initialSeries)
    const tool = ref<Tool>('atlas')
    const { result, scope } = runInVisit(visit, () => useRadarPanel({ series: () => series.value, tool: () => tool.value }))

    scopes.push(scope)
    return { panel: result, visit, series, tool, keyListeners, scope }
}

const pressKey = (keyListeners: Set<(event: KeyboardEvent) => void>, key: string): void => {
    for (const listener of keyListeners) listener({ key } as KeyboardEvent)
}

describe('useRadarPanel', () => {
    it('draws each series’ shape, with the rendered outlines only where the tool shows them', () => {
        const { panel, visit, tool } = startPanel()

        expect(panel.curves.value.map((curve) => curve.key)).toEqual(['7', '-1'])
        expect(panel.outlines.value.length).toBeGreaterThan(0)
        expect(panel.toolName.value).toBe('FOV Atlas')
        visit.compareState.radar.showRendered = false
        expect(panel.outlines.value).toEqual([])
        visit.compareState.radar.showRendered = true
        tool.value = 'wimfov'
        expect(panel.outlines.value).toEqual([])
        expect(panel.toolName.value).toBe('WIMFOV')
    })

    it('looks through the first shape under “What you see” until another is chosen', () => {
        const { panel, visit, series } = startPanel()

        expect(panel.seeing.value).toBe(false)
        expect(panel.sceneProps.value.scene).toBeNull()
        visit.compareState.radar.view = 'see'
        expect(panel.seeing.value).toBe(true)
        expect(panel.through.value?.key).toBe('7')
        expect(panel.throughOptions.value).toEqual([
            { value: '7', label: 'someone #7' },
            { value: '-1', label: 'you' },
        ])
        panel.lookThrough('-1')
        expect(panel.through.value?.key).toBe('-1')
        expect(panel.sceneProps.value.scene).toBe('room')
        expect(panel.throughGaze.value).toBe(own.gaze)
        series.value = []
        expect(panel.seeing.value).toBe(false)
        expect(panel.throughGaze.value).toBe('mixed')
    })

    it('offers each view and scene by name', () => {
        const { panel } = startPanel()

        expect(panel.viewOptions.map((option) => option.label)).toEqual([messages.radar.views.shape, messages.radar.views.see])
        expect(panel.sceneOptions.map((option) => option.value)).toContain('room')
    })

    it('cuts an outline’s note around its model’s unit warning', () => {
        const { panel } = startPanel([single, differing])
        const warning = messages.radar.unitWarning({ degrees: '4.0°' })

        expect(panel.renderedNotes.value).toEqual([
            expect.objectContaining({ key: '7', before: single.renderedNote, warning: null, after: '' }),
            expect.objectContaining({ key: 'g', before: 'Beyond: model average. ', warning, after: '.' }),
        ])
    })

    it('draws the series pointed at bolder until the pointer leaves', () => {
        const { panel } = startPanel()

        expect(panel.highlighted.value).toBeNull()
        panel.pointAt('-1')
        expect(panel.highlighted.value).toBe('-1')
        panel.pointAway()
        expect(panel.highlighted.value).toBeNull()
    })

    it('enlarges and shrinks, closes on Escape only, and never stays enlarged once gone', () => {
        const { panel, visit, keyListeners, scope } = startPanel()

        panel.toggleEnlarged()
        expect(visit.compareState.radar.enlarged).toBe(true)
        pressKey(keyListeners, 'Enter')
        expect(visit.compareState.radar.enlarged).toBe(true)
        pressKey(keyListeners, 'Escape')
        expect(visit.compareState.radar.enlarged).toBe(false)
        panel.toggleEnlarged()
        scope.stop()
        expect(visit.compareState.radar.enlarged).toBe(false)
        expect(keyListeners.size).toBe(0)
    })
})
