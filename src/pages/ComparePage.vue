<script setup lang="ts">
/**
 * Compare: one measuring tool at a time, then the headsets measured with it, as a table or on a
 * radar. The figures come from each headset's aggregate, filtered by the soft filters; a kept
 * measure can be set beside them when it is of the same tool. Each ticked headset has a tab with
 * its measure list, where the visitor picks the measures that stand for it, its highest at first.
 */
import { computed, ref, shallowRef, watch } from 'vue'
import { leadingFigureOfRow, type CompareRow, type MeasureRow } from './compare/columns.ts'
import CompareTable from './compare/CompareTable.vue'
import {
  chooseTool,
  compareState,
  keepHeadsets,
  nextMeasureSlot,
  pickHeadset,
  setMeasures,
  slotOf,
  slotsFull,
  tickMeasureAlone,
  toggleHeadset,
  toggleMeasure,
} from './compare/compareState.ts'
import KeptMeasureCard from './compare/KeptMeasureCard.vue'
import { useDataIndex } from './dataIndex.ts'
import MeasureListSection from './headset/MeasureListSection.vue'
import { createMeasureList, listedEntry, loadOlder, loadUntilListed, matchingEntries, type MeasureList } from './headset/measureList.ts'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import { headsetName, keptMeasureName } from '../components/measureLabels.ts'
import RadarOptions from '../components/radar/RadarOptions.vue'
import RadarPanel from '../components/radar/RadarPanel.vue'
import { aggregateSeries, highestBasis, highestMeasureWords, keptSeries, measureSeries, type RadarSeries } from '../components/radar/radarSeries.ts'
import SegmentedControl from '../components/SegmentedControl.vue'
import { combineCells, figuresOfCombined, figuresOfMeasure, type Combined } from '../lib/fovStats.ts'
import { routeHref, type CompareView } from '../lib/hashRoute.ts'
import type { RenderedAverage } from '../lib/renderedAverage.ts'
import { loadAggregate, loadedValue, loadRenderedAverage, type Loaded } from '../lib/siteData.ts'
import { showsRenderedAverage, toolNameOf, tools, type Tool } from '../lib/submission.ts'
import { headsetsOf, type Aggregate, type DataIndex, type ListedEntry } from '../lib/submissionStore.ts'

const props = withDefaults(defineProps<{ readonly measure?: string | null; readonly view?: CompareView }>(), {
  measure: null,
  view: 'table',
})

const index = useDataIndex()

const toolOptions = tools.map((tool) => ({ value: tool, label: toolNameOf(tool) }))
const viewOptions = [
  { value: 'table', label: 'Table' },
  { value: 'radar', label: 'Radar' },
] as const

/** The view lives in the address, so a reload or a shared link opens the same one. */
function showView(view: CompareView): void {
  window.location.hash = routeHref({ page: 'compare', view, measure: null })
}

const publishedAnything = computed(
  () => index.value?.ok === true && Object.values(index.value.value.headsets).some((byHeadset) => Object.keys(byHeadset).length > 0),
)

/** The tool whose aggregates are loaded, which lags the chosen tool while they load. */
const loadedTool = ref<Tool | null>(null)
const aggregates = shallowRef(new Map<string, Loaded<Aggregate>>())
/**
 * Each model's averaged rendered field of view, for the tools that follow hmdq's definition; a
 * loaded null when it has none. Left out for WIMFOV.
 */
const averages = shallowRef(new Map<string, Loaded<RenderedAverage | null>>())
const averageValue = (headset: string): RenderedAverage | null => loadedValue(averages.value.get(headset))

async function loadTool(tool: Tool, dataIndex: DataIndex): Promise<void> {
  const headsets = [...headsetsOf(dataIndex, tool).keys()]
  const averaged = showsRenderedAverage(tool) ? headsets : []
  const [loaded, loadedAverages] = await Promise.all([
    Promise.all(headsets.map(async (headset) => [headset, await loadAggregate(tool, headset)] as const)),
    Promise.all(averaged.map(async (headset) => [headset, await loadRenderedAverage(dataIndex, headset)] as const)),
  ])
  if (compareState.tool !== tool) return
  aggregates.value = new Map(loaded)
  averages.value = new Map(loadedAverages)
  loadedTool.value = tool
  keepHeadsets((headset) => headsets.includes(headset))
  pickHighestWhenEmpty()
}

watch(
  [() => compareState.tool, index],
  async ([tool, loadedIndex]) => {
    if (tool !== null && loadedIndex?.ok === true && tool !== loadedTool.value) await loadTool(tool, loadedIndex.value)
  },
  { immediate: true },
)

const ready = computed(() => compareState.tool !== null && loadedTool.value === compareState.tool)

const combined = computed(() => {
  const byHeadset = new Map<string, Combined | null>()
  for (const [headset, loaded] of aggregates.value) {
    const aggregate = loadedValue(loaded)
    byHeadset.set(headset, aggregate === null ? null : combineCells(aggregate, compareState.filters))
  }
  return byHeadset
})

const rows = computed<CompareRow[]>(() =>
  [...combined.value].map(([headset, headsetCombined]) => {
    return {
      key: headset,
      headset,
      name: headsetName({ headset }),
      figures: headsetCombined === null ? null : figuresOfCombined(headsetCombined),
      total: loadedValue(aggregates.value.get(headset))?.count ?? 0,
      averaged: averageValue(headset),
    }
  }),
)

const keptSameTool = computed(() =>
  compareState.kept !== null && compareState.kept.tool === compareState.tool ? compareState.kept : null,
)

// A kept measure of a headset with no published measure of this tool still gets its model's average.
watch([() => keptSameTool.value?.headset, loadedTool], async ([headset, tool]) => {
  const dataIndex = loadedValue(index.value)
  if (headset === undefined || headset === '' || tool === null || dataIndex === null || !showsRenderedAverage(tool) || averages.value.has(headset)) return
  const loaded = await loadRenderedAverage(dataIndex, headset)
  if (loadedTool.value === tool) averages.value = new Map([...averages.value, [headset, loaded]])
})

const keptRow = computed<CompareRow | null>(() => {
  const kept = keptSameTool.value
  if (kept === null) return null
  return {
    key: 'kept',
    headset: kept.headset,
    name: keptMeasureName(kept),
    figures: figuresOfMeasure(kept),
    total: 1,
    averaged: averageValue(kept.headset),
  }
})

const filterCounts = computed(() => {
  const tool = compareState.tool
  if (tool === null || !ready.value) return null
  return {
    matching: rows.value.reduce((total, row) => total + (row.figures?.count ?? 0), 0),
    total: rows.value.reduce((total, row) => total + row.total, 0),
    toolName: toolNameOf(tool),
  }
})

/**
 * Opening the radar with nothing ticked shows the two headsets whose highest measures lead, by the
 * figure each was chosen by (see `leadingFigureOf`), so it never starts blank. While another tool's figures load,
 * the rows still belong to the previous tool, so it waits.
 */
function pickHighestWhenEmpty(): void {
  const tool = compareState.tool
  if (props.view !== 'radar' || !ready.value || compareState.picks.length > 0 || tool === null) return
  const leading = rows.value
    .flatMap((row) => {
      const value = leadingFigureOfRow(tool, row)
      return value === undefined || row.figures?.count === 0 ? [] : [{ headset: row.headset, value }]
    })
    .sort((first, second) => second.value - first.value)
    .slice(0, 2)
  for (const { headset } of leading) pickHeadset(headset)
}

watch(() => props.view, pickHighestWhenEmpty)

/** The issue of the headset's highest measure among those the filters let through. */
function highestIssueOf(headset: string): number | undefined {
  const headsetCombined = combined.value.get(headset)
  return headsetCombined !== undefined && headsetCombined !== null && headsetCombined.count > 0
    ? headsetCombined.stats.leaders.highest?.issue
    : undefined
}

/** Each ticked headset's measure list; a list is replaced when its tool changes, so late answers land in a list nobody shows. */
const lists = shallowRef(new Map<string, MeasureList>())

/** Loads a new list far enough to show its ticked measures, then ticks the highest of a headset nothing was chosen for. */
async function openList(list: MeasureList): Promise<void> {
  const { headset } = list
  await loadOlder(list)
  const chosen = compareState.measures.get(headset)
  const highest = chosen === undefined ? highestIssueOf(headset) : undefined
  const wanted = (chosen ?? []).map((pick) => Number(pick.key))
  await loadUntilListed(list, highest === undefined ? wanted : [...wanted, highest])
  if (lists.value.get(headset) !== list || compareState.measures.get(headset) !== undefined) return
  if (highest !== undefined && listedEntry(list, highest) !== undefined) tickMeasureAlone(headset, highest)
}

watch(
  [() => compareState.picks, ready],
  () => {
    const tool = loadedTool.value
    const dataIndex = loadedValue(index.value)
    const opened = new Map<string, MeasureList>()
    if (ready.value && tool !== null && dataIndex !== null) {
      for (const pick of compareState.picks) {
        const existing = lists.value.get(pick.key)
        if (existing?.tool === tool) {
          opened.set(pick.key, existing)
          continue
        }
        const list = createMeasureList(tool, pick.key, headsetsOf(dataIndex, tool).get(pick.key)?.pages ?? 0)
        opened.set(pick.key, list)
        void openList(list)
      }
    }
    lists.value = opened
  },
  { immediate: true },
)

const shownEntries = computed(() => new Map([...lists.value].map(([headset, list]) => [headset, matchingEntries(list, compareState.filters)])))

// A ticked measure the filters hide has no row left to untick it, so it stops standing for its headset.
watch(shownEntries, (shown) => {
  for (const [headset, entries] of shown) {
    const list = lists.value.get(headset)
    const chosen = compareState.measures.get(headset)
    if (list === undefined || chosen === undefined) continue
    const hidden = chosen.filter((pick) => {
      const issue = Number(pick.key)
      return listedEntry(list, issue) !== undefined && !entries.some((listed) => listed.issue === issue)
    })
    if (hidden.length > 0) setMeasures(headset, chosen.filter((pick) => !hidden.includes(pick)))
  }
})

interface ChosenMeasure {
  readonly headset: string
  readonly slot: number
  readonly listed: ListedEntry
}

/** The ticked measures whose rows are loaded, headset by headset in the order the headsets were ticked. */
const chosenMeasures = computed<ChosenMeasure[]>(() =>
  compareState.picks.flatMap((headsetPick) => {
    const list = lists.value.get(headsetPick.key)
    return (compareState.measures.get(headsetPick.key) ?? []).flatMap((pick) => {
      const listed = list === undefined ? undefined : listedEntry(list, Number(pick.key))
      return listed === undefined ? [] : [{ headset: headsetPick.key, slot: pick.slot, listed }]
    })
  }),
)

const measureRows = computed<MeasureRow[]>(() =>
  chosenMeasures.value.map(({ headset, slot, listed }) => ({
    key: String(listed.issue),
    headset,
    name: headsetName({ headset }),
    figures: figuresOfMeasure(listed.entry.submission),
    total: 1,
    averaged: averageValue(headset),
    issue: listed.issue,
    author: listed.entry.author,
    slot,
  })),
)

/**
 * Each ticked headset's mean, and the model's averaged outline beside its measures, in the
 * headset's colour, then each measure ticked for it, in its own colour.
 */
const radarSeries = computed<RadarSeries[]>(() => {
  const tool = compareState.tool
  if (tool === null) return []
  const chosen = chosenMeasures.value
  const series = compareState.picks.flatMap((pick) => {
    const name = headsetName({ headset: pick.key })
    const own = chosen.filter((measure) => measure.headset === pick.key)
    const group: RadarSeries = {
      ...aggregateSeries({
        key: pick.key,
        name,
        colour: pick.slot,
        combined: combined.value.get(pick.key) ?? null,
        highest: false,
        seeText: `the mean on the ${name}`,
        tool,
        average: averages.value.get(pick.key) ?? null,
      }),
      outlineAlone: own.length > 0,
    }
    const highest = highestIssueOf(pick.key)
    const measures = own.map(({ slot, listed: { issue, entry } }): RadarSeries => {
      const isHighest = issue === highest
      return {
        ...measureSeries({
          key: String(issue),
          label: isHighest ? `${name} · ${highestMeasureWords(tool)}` : name,
          name: own.length > 1 ? `${name} #${String(issue)}` : name,
          colour: slot,
          seeText: isHighest ? `the ${highestMeasureWords(tool)} on the ${name}` : `the measure ${entry.author} sent in issue #${String(issue)} on the ${name}`,
          submission: entry.submission,
        }),
        drawn: { issue, author: entry.author },
        rendered: undefined,
        renderedNote: '',
      }
    })
    return [group, ...measures]
  })
  const kept = keptSameTool.value
  return kept !== null && compareState.keptOnRadar ? [...series, keptSeries(kept)] : series
})

const headsetChoices = computed(() =>
  rows.value
    .map((row) => ({ headset: row.headset, name: row.name, slot: slotOf(compareState.picks, row.headset) }))
    .sort((first, second) => first.name.localeCompare(second.name)),
)
const pickedNames = computed(() => compareState.picks.map((pick) => headsetName({ headset: pick.key })).join(', '))
const full = computed(() => slotsFull())

/** With nothing published, the only thing to show is a kept measure. */
const showsResults = computed(() => publishedAnything.value || compareState.kept !== null)

/** The headset whose measure list is shown; the first ticked one until another tab is chosen. */
const chosenTab = ref<string | null>(null)
const openTab = computed(() => compareState.picks.find((pick) => pick.key === chosenTab.value)?.key ?? compareState.picks[0]?.key ?? null)
const tabOptions = computed(() => compareState.picks.map((pick) => ({ value: pick.key, label: headsetName({ headset: pick.key }) })))
const tabList = computed(() => (openTab.value === null ? undefined : lists.value.get(openTab.value)))
const openSlots = computed(
  () => new Map((openTab.value === null ? [] : (compareState.measures.get(openTab.value) ?? [])).map((pick) => [Number(pick.key), pick.slot])),
)
const openFull = computed(() => openTab.value !== null && nextMeasureSlot(openTab.value) === undefined)

function toggleTabMeasure(issue: number): void {
  if (openTab.value !== null) toggleMeasure(openTab.value, issue)
}

/** Ticks the open tab's highest measure alone, loading older pages until its row is listed. */
async function tickHighest(): Promise<void> {
  const list = tabList.value
  const issue = list === undefined ? undefined : highestIssueOf(list.headset)
  if (list === undefined || issue === undefined) return
  await loadUntilListed(list, [issue])
  if (lists.value.get(list.headset) === list && listedEntry(list, issue) !== undefined) tickMeasureAlone(list.headset, issue)
}
</script>

<template>
  <div>
    <h1>Compare headsets</h1>
    <p class="muted">
      {{
        view === 'radar'
          ? 'Several headsets on one radar. The further from the centre, the more you see in that direction.'
          : 'One row per headset model. Tick headsets to compare them, then pick their measures below; click a row for everything measured on it.'
      }}
    </p>
    <div class="toolbar">
      <div class="control-group">
        <div class="field-label">
          Measuring tool
        </div>
        <SegmentedControl
          :model-value="compareState.tool ?? ''"
          label="Measuring tool"
          :options="toolOptions"
          @update:model-value="(tool) => chooseTool(tool as Tool)"
        />
      </div>
      <div class="control-group">
        <div class="field-label">
          Show as
        </div>
        <SegmentedControl
          :model-value="view"
          label="Show as"
          :options="viewOptions"
          @update:model-value="showView"
        />
      </div>
    </div>
    <DataIndexState :index="index" />
    <p
      v-if="index?.ok === true && !publishedAnything"
      class="note"
    >
      No measures are published yet. <a :href="routeHref({ page: 'submit' })">Add the first one</a>.
    </p>
    <div
      v-if="index?.ok === true"
      class="side-layout"
    >
      <div>
        <section
          v-if="view === 'radar' && compareState.tool !== null && showsResults"
          class="card"
          aria-label="Radar options"
        >
          <div class="control-group">
            <div class="field-label">
              Headsets
            </div>
            <div
              v-if="headsetChoices.length > 0"
              class="chips"
              role="group"
              aria-label="Headsets on the radar"
            >
              <button
                v-for="choice in headsetChoices"
                :key="choice.headset"
                type="button"
                class="chip"
                :class="{ on: choice.slot !== undefined }"
                :aria-pressed="choice.slot !== undefined"
                :disabled="full && choice.slot === undefined"
                @click="toggleHeadset(choice.headset)"
              >
                <span
                  class="swatch"
                  :class="choice.slot === undefined ? undefined : `series-${choice.slot}`"
                />{{ choice.name }}
              </button>
            </div>
            <p
              v-else
              class="small muted"
            >
              No headset has {{ toolNameOf(compareState.tool) }} measures yet.
            </p>
          </div>
          <RadarOptions :tool="compareState.tool" />
        </section>
        <FilterPanel
          v-if="publishedAnything"
          :counts="filterCounts"
        />
        <KeptMeasureCard :from-link="props.measure" />
      </div>
      <div v-if="showsResults">
        <div
          v-if="compareState.tool === null"
          class="card empty"
        >
          <strong>Pick a measuring tool first</strong>
          Each tool is its own standard, so this page only ever shows one at a time.
          <div class="tool-buttons">
            <button
              v-for="option in toolOptions"
              :key="option.value"
              type="button"
              class="button"
              @click="chooseTool(option.value)"
            >
              {{ option.label }}
            </button>
          </div>
          <a :href="routeHref({ page: 'method', section: null })">Why can't I see them together?</a>
        </div>
        <p
          v-else-if="!ready"
          class="muted"
        >
          Loading the {{ toolNameOf(compareState.tool) }} measures…
        </p>
        <template v-else-if="view === 'table'">
          <CompareTable
            :tool="compareState.tool"
            :rows="rows"
            :kept-row="keptRow"
            :measure-rows="measureRows"
          />
          <p
            v-if="rows.length === 0 && publishedAnything"
            class="small muted"
          >
            No {{ toolNameOf(compareState.tool) }} measures are published yet.
          </p>
          <div
            v-if="compareState.picks.length > 0"
            class="pick-bar"
          >
            <span class="names"><strong>{{ compareState.picks.length }}</strong> selected: {{ pickedNames }}</span>
            <button
              type="button"
              class="button"
              @click="showView('radar')"
            >
              Show on radar
            </button>
            <button
              type="button"
              class="button ghost"
              @click="keepHeadsets(() => false)"
            >
              Clear
            </button>
          </div>
        </template>
        <RadarPanel
          v-else
          :series="radarSeries"
          :tool="compareState.tool"
          empty-text="Nothing to draw: pick headsets on the left, or tick them in the table."
        />
        <section
          v-if="ready && openTab !== null && tabList !== undefined"
          class="picked-measures"
          aria-labelledby="picked-measures-heading"
        >
          <h2 id="picked-measures-heading">
            Measures compared
          </h2>
          <p class="small muted">
            Tick the measures that stand for each headset, on the radar and in the table.
          </p>
          <SegmentedControl
            :model-value="openTab"
            label="Headset"
            :options="tabOptions"
            @update:model-value="(headset) => (chosenTab = headset)"
          />
          <div class="control-group highest-row">
            <button
              type="button"
              class="button ghost"
              :disabled="highestIssueOf(openTab) === undefined || tabList.loading"
              @click="tickHighest"
            >
              Highest
            </button>
            <span class="small muted">Ticks the {{ highestMeasureWords(tabList.tool) }} ({{ highestBasis(tabList.tool) }}) alone.</span>
          </div>
          <MeasureListSection
            :tool="tabList.tool"
            :list="tabList"
            :entries="shownEntries.get(openTab) ?? []"
            :slots="openSlots"
            :full="openFull"
            @toggle="toggleTabMeasure"
          />
        </section>
      </div>
    </div>
  </div>
</template>

<style scoped>
.picked-measures {
  margin-top: 24px;
}
.highest-row {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: 8px;
  margin-top: 12px;
}
.tool-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 18px 0;
}
</style>
