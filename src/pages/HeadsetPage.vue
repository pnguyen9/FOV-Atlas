<script setup lang="ts">
/**
 * One headset model: its figures per tool (one tool at a time), the radar of the measures ticked
 * in the list, the highest ticked on opening, or the measure the link names, with the mean of
 * everyone who matches the filters when asked, every published measure and the visitor's own
 * compare-only ones, the model's averaged rendered field of view, and its catalog entry.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { formatCell, headlineColumnsFor, type CompareRow } from './compare/columns.ts'
import CatalogInfo from './headset/CatalogInfo.vue'
import DirectionStats from './headset/DirectionStats.vue'
import RenderedAverageSection from './headset/RenderedAverageSection.vue'
import HighestButton from './measures/HighestButton.vue'
import MeasureListSection from './measures/MeasureListSection.vue'
import { createMeasureList, listedEntry, loadOlder, type MeasureList } from './measures/measureList.ts'
import { useMeasurePicks } from './measures/useMeasurePicks.ts'
import { useDataIndex } from './dataIndex.ts'
import { useKeyedLoad } from './toolFigures.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import RadarOptions from '../components/radar/RadarOptions.vue'
import RadarPanel from '../components/radar/RadarPanel.vue'
import { aggregateSeries, measureSeries, type RadarSeries } from '../components/radar/radarSeries.ts'
import { useMessages } from '../i18n/useMessages.ts'
import SegmentedControl from '../components/SegmentedControl.vue'
import { combineCells, figuresOfCombined, highestIssueOf } from '../lib/fovStats.ts'
import { catalogHeadset } from '../lib/headsets.ts'
import { routeHref, type LinkedMeasure } from '../lib/hashRoute.ts'
import type { RenderedAverage } from '../lib/renderedAverage.ts'
import { loadedValue, type Loaded } from '../lib/publishedFiles.ts'
import { showsRenderedAverage, toolNameOf, tools, type Tool } from '../lib/submission.ts'
import { headsetsOf, type Aggregate } from '../lib/storeSchema.ts'
import { seriesSlotCount, togglePick, useCompareState, type SeriesPick } from '../state/compareState.ts'
import { useDataSource } from '../state/dataSource.ts'
import { measureNamingOf, useLocalMeasures } from '../state/localMeasures.ts'

const props = withDefaults(defineProps<{ readonly headset: string; readonly measure?: LinkedMeasure | null }>(), { measure: null })

/** Everyone's mean takes the first colour; ticked measures take the next ones. */
const firstMeasureSlot = 2

const catalog = computed(() => catalogHeadset(props.headset))

const index = useDataIndex()
const dataSource = useDataSource()
const compareState = useCompareState()
const messages = useMessages()
const { localEntriesOf, measuredHeadsetsOf } = useLocalMeasures()

const availableTools = computed(() => {
  const dataIndex = loadedValue(index.value)
  return dataIndex === null
    ? []
    : tools.filter((tool) => measuredHeadsetsOf(headsetsOf(dataIndex, tool).keys(), tool).has(props.headset))
})
const chosenTool = ref<Tool | null>(props.measure?.tool ?? null)
watch(
  () => props.measure,
  (measure) => {
    if (measure !== null) chosenTool.value = measure.tool
  },
)
const tool = computed<Tool | null>(() => {
  const available = availableTools.value
  if (chosenTool.value !== null && available.includes(chosenTool.value)) return chosenTool.value
  if (compareState.tool !== null && available.includes(compareState.tool)) return compareState.tool
  return available[0] ?? null
})
const toolOptions = computed(() => availableTools.value.map((available) => ({ value: available, label: toolNameOf(available) })))

/** Shown for the tools that show it, and while the model has no measure at all. */
const showsAverage = computed(() => tool.value === null || showsRenderedAverage(tool.value))

/** Null while loading or when the model has none; the section tells which. */
const average = shallowRef<Loaded<RenderedAverage | null> | null>(null)

useKeyedLoad({
  key: () => {
    const dataIndex = loadedValue(index.value)
    return dataIndex === null || !showsAverage.value ? null : { dataIndex, headset: props.headset }
  },
  onWanted: () => {
    average.value = null
  },
  load: ({ dataIndex, headset }) => dataSource.loadRenderedAverage(dataIndex, headset),
  onLoaded: (loaded) => {
    average.value = loaded
  },
})
const modelAverage = computed(() => loadedValue(average.value))

const aggregate = shallowRef<Loaded<Aggregate> | null>(null)
/** Replaced for each headset and tool, so answers to requests made for another one land in a list nobody shows. */
const list = shallowRef<MeasureList | null>(null)
const picks = ref<SeriesPick[]>([])

const combined = computed(() => {
  const loaded = loadedValue(aggregate.value)
  return loaded === null ? null : combineCells(loaded, compareState.filters)
})

const { shownEntries, tickAlone, tickHighest, canTickHighest } = useMeasurePicks({
  lists: () => new Map<string, MeasureList>(list.value === null ? [] : [[list.value.headset, list.value]]),
  highestOf: () => highestIssueOf(combined.value),
  picks: {
    get: () => picks.value,
    set: (_headset, kept) => {
      picks.value = kept
    },
    tickAlone: (_headset, issue) => {
      picks.value = [{ key: String(issue), slot: firstMeasureSlot }]
    },
  },
})

useKeyedLoad({
  key: () => {
    const dataIndex = loadedValue(index.value)
    const currentTool = tool.value
    return currentTool === null || dataIndex === null ? null : { dataIndex, tool: currentTool, headset: props.headset, measure: props.measure }
  },
  onWanted: () => {
    aggregate.value = null
    list.value = null
    picks.value = []
  },
  load: async ({ dataIndex, tool: currentTool, headset }) => {
    const opened = createMeasureList(dataSource, currentTool, headset, headsetsOf(dataIndex, currentTool).get(headset)?.pages ?? 0, () =>
      localEntriesOf(currentTool, headset),
    )
    const [loadedAggregate] = await Promise.all([dataSource.loadFigures(dataIndex, currentTool, headset), loadOlder(opened)])
    return { opened, loadedAggregate }
  },
  onLoaded: async ({ opened, loadedAggregate }, { tool: currentTool, measure: linked }) => {
    list.value = opened
    aggregate.value = loadedAggregate
    if (linked?.tool !== currentTool || !(await tickAlone(opened, linked.issue))) await tickHighest(opened)
  },
})

const figures = computed(() => (combined.value === null ? null : figuresOfCombined(combined.value)))
const totalCount = computed(() => loadedValue(aggregate.value)?.count ?? 0)

const filterCounts = computed(() =>
  tool.value === null || combined.value === null
    ? null
    : { matching: combined.value.count, total: totalCount.value, toolName: toolNameOf(tool.value) },
)

const slots = computed(() => new Map(picks.value.map((pick) => [Number(pick.key), pick.slot])))
const full = computed(() => picks.value.length > seriesSlotCount - firstMeasureSlot)

function togglePicked(issue: number): void {
  picks.value = togglePick(picks.value, String(issue), firstMeasureSlot)
}

const radarSeries = computed<RadarSeries[]>(() => {
  const currentTool = tool.value
  if (currentTool === null) return []
  const series: RadarSeries[] = [
    aggregateSeries({
      words: messages.radar.series,
      key: 'everyone',
      name: 'Everyone',
      colour: 1,
      combined: combined.value,
      seeText: 'the mean of everyone who matches the filters',
      tool: currentTool,
      average: average.value,
    }),
  ]
  for (const pick of picks.value) {
    const listed = list.value === null ? undefined : listedEntry(list.value, Number(pick.key))
    if (listed === undefined) continue
    const { local, sender, issue, phrase } = measureNamingOf(listed)
    series.push(
      measureSeries({
        words: messages.radar.series,
        key: pick.key,
        label: issue === null ? `${sender} · compare only` : `${sender} · issue #${String(issue)}`,
        name: issue === null ? sender : `${sender} #${String(issue)}`,
        colour: pick.slot,
        dashed: local,
        seeText: phrase,
        submission: listed.entry.submission,
        ownOutline: true,
      }),
    )
  }
  return series
})

const emptyRadarText = computed(() =>
  combined.value?.count === 0
    ? 'Nothing to draw: no measure matches the filters.'
    : 'Nothing to draw: tick measures in the list below, or show the mean.',
)

const headlines = computed(() => {
  if (tool.value === null || figures.value === null) return []
  const row: CompareRow = {
    key: props.headset,
    headset: props.headset,
    name: '',
    figures: figures.value,
    total: totalCount.value,
    averaged: modelAverage.value,
  }
  return headlineColumnsFor(tool.value, messages.compare).map((column) => ({ id: column.id, label: column.label, title: column.title, value: formatCell(column, row) }))
})
</script>

<template>
  <div>
    <p>
      <a :href="routeHref({ page: 'compare', view: 'table' })">← Compare</a>
    </p>
    <h1>{{ catalog?.name ?? 'Unknown headset' }}</h1>
    <p v-if="catalog === undefined">
      No headset in the list has this address.
    </p>
    <template v-else>
      <DataIndexState :index="index" />
      <p
        v-if="index?.ok === true && tool === null"
        class="note"
      >
        No measures of this headset are published yet. <a :href="routeHref({ page: 'submit', measure: null })">Add the first one</a>.
      </p>
      <template v-else-if="tool !== null">
        <div class="control-group">
          <div class="field-label">
            Measuring tool
          </div>
          <SegmentedControl
            :model-value="tool"
            label="Measuring tool"
            :options="toolOptions"
            @update:model-value="(picked) => (chosenTool = picked)"
          />
        </div>
        <p
          v-if="aggregate === null"
          class="muted"
        >
          Loading the {{ toolNameOf(tool) }} measures…
        </p>
        <p
          v-else-if="!aggregate.ok"
          class="problem"
        >
          The {{ toolNameOf(tool) }} figures couldn't be loaded. Try again in a moment.
        </p>
        <div
          v-if="figures !== null"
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
              {{ figures.count }}<span class="small muted"> / {{ totalCount }}</span>
            </div>
            <div class="kpi-label">
              Measures (filtered / all)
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
              aria-label="Radar options"
            >
              <HighestButton
                v-if="list !== null"
                :tool="tool"
                :disabled="!canTickHighest(list)"
                @tick="tickHighest(list)"
              />
              <RadarOptions :tool="tool" />
            </section>
            <FilterPanel :counts="filterCounts" />
          </div>
          <div>
            <RadarPanel
              :series="radarSeries"
              :tool="tool"
              :empty-text="emptyRadarText"
            />
            <section aria-labelledby="figures-heading">
              <h2 id="figures-heading">
                {{ toolNameOf(tool) }} figures
              </h2>
              <DirectionStats
                v-if="combined !== null && combined.count > 0"
                :stats="combined.stats"
              />
              <p
                v-else-if="combined !== null"
                class="muted"
              >
                No measure matches the filters.
              </p>
            </section>
          </div>
        </div>
        <section
          v-if="aggregate !== null"
          aria-labelledby="submissions-heading"
        >
          <h2 id="submissions-heading">
            Individual measures
          </h2>
          <p class="small muted">
            Tick measures to put them on the radar above. A name opens everything that person sent; the number opens the GitHub issue.
          </p>
          <MeasureListSection
            v-if="list !== null"
            :tool="tool"
            :list="list"
            :entries="shownEntries.get(list.headset) ?? []"
            :slots="slots"
            :full="full"
            @toggle="togglePicked"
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
