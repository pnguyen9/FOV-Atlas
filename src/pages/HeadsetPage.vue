<script setup lang="ts">
/**
 * One headset model: its figures per tool (one tool at a time), the radar of the measures ticked
 * in the list, the highest ticked on opening, or the measure the link names, with the mean of
 * everyone who matches the filters when asked, every published measure and the visitor's own
 * compare-only ones, the model's averaged rendered field of view, and its catalog entry. Its logic
 * is in `useHeadsetPresenter`.
 */
import { computed } from 'vue'
import CatalogInfo from './headset/CatalogInfo.vue'
import DirectionStats from './headset/DirectionStats.vue'
import RenderedAverageSection from './headset/RenderedAverageSection.vue'
import { useHeadsetPresenter } from './headset/useHeadsetPresenter.ts'
import HighestButton from './measures/HighestButton.vue'
import MeasureListSection from './measures/MeasureListSection.vue'
import { useDataIndex } from './dataIndex.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import MatchCount from '../components/MatchCount.vue'
import LinkInMessage from '../components/LinkInMessage.vue'
import RadarOptions from '../components/radar/RadarOptions.vue'
import RadarPanel from '../components/radar/RadarPanel.vue'
import ShapeFigureLines from './radar/ShapeFigureLines.vue'
import SegmentedControl from '../components/SegmentedControl.vue'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { catalogHeadset } from '../lib/headsets.ts'
import { routeHref, type LinkedMeasure } from '../lib/hashRoute.ts'
import { toolNameOf } from '../lib/submission.ts'
import { useCompareState } from '../state/compareState.ts'

const props = withDefaults(defineProps<{ readonly headset: string; readonly measure?: LinkedMeasure | null }>(), { measure: null })

const catalog = computed(() => catalogHeadset(props.headset))
const index = useDataIndex()
const compareState = useCompareState()
const messages = useMessages()
const words = messages.headsetPage
const toolWords = messages.toolPage
const nothingPublished = aroundValue((link) => words.nothingPublished({ link }))

const {
    tool,
    toolOptions,
    chooseTool,
    showsAverage,
    average,
    aggregate,
    combined,
    totalCount,
    headlines,
    filterCounts,
    list,
    shownEntries,
    slots,
    full,
    togglePicked,
    loadOlderMeasures,
    tickHighest,
    canTickHighest,
    radarSeries,
    shapeFigures,
    emptyRadarText,
} = useHeadsetPresenter({ index, headset: () => props.headset, measure: () => props.measure })
</script>

<template>
    <div>
        <p>
            <a :href="routeHref({ page: 'compare', view: 'table' })">{{ messages.backLink.compare }}</a>
        </p>
        <h1>{{ catalog?.name ?? words.unknown }}</h1>
        <p v-if="catalog === undefined">
            {{ words.notListed }}
        </p>
        <template v-else>
            <DataIndexState :loaded="index" />
            <p
                v-if="index?.ok === true && tool === null"
                class="note"
            >
                <LinkInMessage
                    :message="nothingPublished"
                    :href="routeHref({ page: 'submit', measure: null })"
                    :label="toolWords.addFirst"
                />
            </p>
            <template v-else-if="tool !== null">
                <div class="control-group">
                    <div class="field-label">
                        {{ toolWords.tool }}
                    </div>
                    <SegmentedControl
                        :model-value="tool"
                        :label="toolWords.tool"
                        :options="toolOptions"
                        @update:model-value="chooseTool"
                    />
                </div>
                <p
                    v-if="aggregate === null"
                    class="muted"
                >
                    {{ toolWords.loading({ tool: toolNameOf(tool) }) }}
                </p>
                <p
                    v-else-if="!aggregate.ok"
                    class="problem"
                >
                    {{ words.failed({ tool: toolNameOf(tool) }) }}
                </p>
                <div
                    v-if="combined !== null"
                    class="kpis"
                >
                    <div
                        v-for="headline in headlines"
                        :key="headline.id"
                        class="kpi"
                        :title="headline.title"
                    >
                        <div class="kpi-value">
                            {{ headline.value }}
                        </div>
                        <div class="kpi-label">
                            {{ headline.label }}
                        </div>
                    </div>
                    <div class="kpi">
                        <div class="kpi-value">
                            {{ combined.count }}<span class="small muted"> / {{ totalCount }}</span>
                        </div>
                        <div class="kpi-label">
                            {{ words.counts }}
                        </div>
                    </div>
                </div>
                <div
                    v-if="aggregate !== null"
                    class="side-layout"
                >
                    <div>
                        <section
                            class="card"
                            :aria-label="toolWords.radarOptions"
                        >
                            <HighestButton
                                v-if="list !== null"
                                :tool="tool"
                                :disabled="!canTickHighest(list)"
                                @tick="tickHighest(list)"
                            />
                            <RadarOptions :tool="tool" />
                        </section>
                        <FilterPanel
                            v-model:filters="compareState.filters"
                        >
                            <MatchCount :counts="filterCounts" />
                        </FilterPanel>
                    </div>
                    <div>
                        <ShapeFigureLines
                            v-if="shapeFigures.length > 0"
                            :lines="shapeFigures"
                        />
                        <RadarPanel
                            :series="radarSeries"
                            :tool="tool"
                            :empty-text="emptyRadarText"
                        />
                        <section aria-labelledby="figures-heading">
                            <h2 id="figures-heading">
                                {{ words.figures({ tool: toolNameOf(tool) }) }}
                            </h2>
                            <DirectionStats
                                v-if="combined !== null && combined.count > 0"
                                :stats="combined.stats"
                            />
                            <p
                                v-else-if="combined !== null"
                                class="muted"
                            >
                                {{ words.noMatch }}
                            </p>
                        </section>
                    </div>
                </div>
                <section
                    v-if="aggregate !== null"
                    aria-labelledby="submissions-heading"
                >
                    <h2 id="submissions-heading">
                        {{ words.measures }}
                    </h2>
                    <p class="small muted">
                        {{ words.measuresHint }}
                    </p>
                    <MeasureListSection
                        v-if="list !== null"
                        :tool="tool"
                        :list="list"
                        :entries="shownEntries"
                        :slots="slots"
                        :full="full"
                        @toggle="togglePicked"
                        @older="loadOlderMeasures"
                    />
                </section>
            </template>
            <RenderedAverageSection
                v-if="index?.ok === true && showsAverage"
                :average="average"
            />
            <CatalogInfo :headset="catalog" />
        </template>
    </div>
</template>

<style scoped>
section + section {
  margin-top: 8px;
}
.side-layout + section {
  margin-top: 24px;
}
</style>
