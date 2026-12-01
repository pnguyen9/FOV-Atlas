<script setup lang="ts">
/**
 * One headset model: its figures per tool (one tool at a time), the radar of the measures ticked
 * in the list, the highest ticked on opening, or the measure the link names, with the mean of
 * everyone who matches the filters when asked, every published measure and the visitor's own
 * compare-only ones, the model's averaged rendered field of view, and its catalog entry.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { formatCell, headlineColumnsFor, type CompareRow } from './compare/columns.ts'
import { compareState, seriesSlotCount, togglePick, type SeriesPick } from './compare/compareState.ts'
import { isLocalIssue, localEntriesOf } from './compare/localMeasures.ts'
import CatalogInfo from './headset/CatalogInfo.vue'
import DirectionStats from './headset/DirectionStats.vue'
import RenderedAverageSection from './headset/RenderedAverageSection.vue'
import MeasureListSection from './headset/MeasureListSection.vue'
import { createMeasureList, listedEntry, loadOlder, loadUntilListed, matchingEntries, type MeasureList } from './headset/measureList.ts'
import { useDataIndex } from './dataIndex.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import RadarOptions from '../components/radar/RadarOptions.vue'
import RadarPanel from '../components/radar/RadarPanel.vue'
import { aggregateSeries, highestBasis, highestMeasureWords, measureSeries, type RadarSeries } from '../components/radar/radarSeries.ts'
import SegmentedControl from '../components/SegmentedControl.vue'
import { combineCells, figuresOfCombined } from '../lib/fovStats.ts'
import { catalogHeadset } from '../lib/headsets.ts'
import { routeHref, type LinkedMeasure } from '../lib/hashRoute.ts'
import type { RenderedAverage } from '../lib/renderedAverage.ts'
import { loadAggregate, loadedValue, loadRenderedAverage, type Loaded } from '../lib/siteData.ts'
import { showsRenderedAverage, toolNameOf, tools, type Tool } from '../lib/submission.ts'
import { emptyAggregate, headsetsOf, type Aggregate } from '../lib/submissionStore.ts'

const props = withDefaults(defineProps<{ readonly headset: string; readonly measure?: LinkedMeasure | null }>(), { measure: null })

/** Everyone's mean takes the first colour; ticked measures take the next ones. */
const firstMeasureSlot = 2

const catalog = computed(() => catalogHeadset(props.headset))

const index = useDataIndex()

const availableTools = computed(() => {
  const dataIndex = loadedValue(index.value)
  return dataIndex === null
    ? []
    : tools.filter((tool) => headsetsOf(dataIndex, tool).has(props.headset) || localEntriesOf(tool, props.headset).length > 0)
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

watch(
  [index, () => props.headset, showsAverage],
  async ([loadedIndex, headset, shown]) => {
    average.value = null
    const dataIndex = loadedValue(loadedIndex)
    if (dataIndex === null || !shown) return
    const loaded = await loadRenderedAverage(dataIndex, headset)
    if (headset === props.headset && showsAverage.value) average.value = loaded
  },
  { immediate: true },
)
const modelAverage = computed(() => loadedValue(average.value))

const aggregate = shallowRef<Loaded<Aggregate> | null>(null)
/** Replaced for each headset and tool, so answers to requests made for another one land in a list nobody shows. */
const list = shallowRef<MeasureList | null>(null)
const picks = ref<SeriesPick[]>([])

watch(
  [tool, () => props.headset, () => props.measure],
  async ([currentTool, headset]) => {
    aggregate.value = null
    list.value = null
    picks.value = []
    const dataIndex = loadedValue(index.value)
    if (currentTool === null || dataIndex === null) return
    const summary = headsetsOf(dataIndex, currentTool).get(headset)
    const opened = createMeasureList(currentTool, headset, summary?.pages ?? 0)
    list.value = opened
    // A tool with only the visitor's own measures of the headset has no figures to load.
    const figures = summary === undefined ? Promise.resolve({ ok: true, value: emptyAggregate(currentTool, headset) } as const) : loadAggregate(currentTool, headset)
    const [loadedAggregate] = await Promise.all([figures, loadOlder(opened)])
    if (list.value !== opened) return
    aggregate.value = loadedAggregate
    const linked = props.measure
    if (linked?.tool !== currentTool || !(await tickAlone(linked.issue))) await tickHighest()
  },
  { immediate: true },
)

const combined = computed(() => {
  const loaded = loadedValue(aggregate.value)
  return loaded === null ? null : combineCells(loaded, compareState.filters)
})

/** The issue of the measure leading the highest among those the filters let through. */
const highestIssue = computed(() => (combined.value !== null && combined.value.count > 0 ? combined.value.stats.leaders.highest?.issue : undefined))

/** Ticks one measure alone, loading older pages until its row is listed; false when it never is. */
async function tickAlone(issue: number): Promise<boolean> {
  const opened = list.value
  if (opened === null) return false
  await loadUntilListed(opened, [issue])
  if (list.value !== opened || !matchingEntries(opened, compareState.filters).some((entry) => entry.issue === issue)) return false
  picks.value = [{ key: String(issue), slot: firstMeasureSlot }]
  return true
}

async function tickHighest(): Promise<void> {
  const issue = highestIssue.value
  if (issue !== undefined) await tickAlone(issue)
}
const figures = computed(() => (combined.value === null ? null : figuresOfCombined(combined.value)))
const totalCount = computed(() => loadedValue(aggregate.value)?.count ?? 0)

const filterCounts = computed(() =>
  tool.value === null || combined.value === null
    ? null
    : { matching: combined.value.count, total: totalCount.value, toolName: toolNameOf(tool.value) },
)

const shownEntries = computed(() => (list.value === null ? [] : matchingEntries(list.value, compareState.filters)))
const slots = computed(() => new Map(picks.value.map((pick) => [Number(pick.key), pick.slot])))
const full = computed(() => picks.value.length > seriesSlotCount - firstMeasureSlot)

function togglePicked(issue: number): void {
  picks.value = togglePick(picks.value, String(issue), firstMeasureSlot)
}

// A ticked measure the filters hide has no row left to untick it, so it leaves the radar too.
watch(shownEntries, (shown) => {
  const shownKeys = new Set(shown.map(({ issue }) => String(issue)))
  if (picks.value.some((pick) => !shownKeys.has(pick.key))) picks.value = picks.value.filter((pick) => shownKeys.has(pick.key))
})

const radarSeries = computed<RadarSeries[]>(() => {
  const currentTool = tool.value
  if (currentTool === null) return []
  const series: RadarSeries[] = [
    aggregateSeries({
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
    const { submission, author } = listed.entry
    const local = isLocalIssue(listed.issue)
    series.push(
      measureSeries({
        key: pick.key,
        label: local ? 'you · compare only' : `${author} · issue #${pick.key}`,
        name: local ? 'you' : `${author} #${pick.key}`,
        colour: pick.slot,
        dashed: local,
        seeText: local ? 'your measure' : `the measure ${author} sent in issue #${pick.key}`,
        submission,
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
  return headlineColumnsFor(tool.value).map((column) => ({ id: column.id, label: column.label, title: column.title, value: formatCell(column, row) }))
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
              <div class="control-group">
                <button
                  type="button"
                  class="button ghost"
                  :disabled="highestIssue === undefined || list?.loading !== false"
                  @click="tickHighest"
                >
                  Highest
                </button>
                <p class="small muted hint">
                  Ticks only the {{ highestMeasureWords(tool) }}, by {{ highestBasis(tool) }}.
                </p>
              </div>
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
            Tick measures to put them on the radar above. A name leads to everything that person sent, the number to the GitHub issue.
          </p>
          <MeasureListSection
            v-if="list !== null"
            :tool="tool"
            :list="list"
            :entries="shownEntries"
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
