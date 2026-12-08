<script setup lang="ts">
/** Compare's template and wiring; its logic is in `useComparePresenter`. */
import CompareTable from './compare/CompareTable.vue'
import { useComparePresenter } from './compare/useComparePresenter.ts'
import { useDataIndex } from './dataIndex.ts'
import HighestButton from './measures/HighestButton.vue'
import MeasureListSection from './measures/MeasureListSection.vue'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import RadarOptions from '../components/radar/RadarOptions.vue'
import RadarPanel from '../components/radar/RadarPanel.vue'
import SegmentedControl from '../components/SegmentedControl.vue'
import { routeHref, type CompareView } from '../lib/hashRoute.ts'
import { toolNameOf, tools, type Tool } from '../lib/submission.ts'
import { useCompareState } from '../state/compareState.ts'

const props = withDefaults(defineProps<{ readonly view?: CompareView }>(), { view: 'table' })

const index = useDataIndex()
const compareState = useCompareState()
const { chooseTool, keepHeadsets, toggleHeadset } = compareState
const {
  publishedAnything,
  showsResults,
  ready,
  rows,
  measureRows,
  filterCounts,
  radarSeries,
  headsetChoices,
  pickedNames,
  full,
  openTab,
  chooseTab,
  tabOptions,
  tabList,
  openSlots,
  openFull,
  toggleTabMeasure,
  shownEntries,
  tickHighest,
  canTickHighest,
} = useComparePresenter({ index, view: () => props.view })

const toolOptions = tools.map((tool) => ({ value: tool, label: toolNameOf(tool) }))
const viewOptions = [
  { value: 'table', label: 'Table' },
  { value: 'radar', label: 'Radar' },
] as const

/** The view lives in the address, so a reload or a shared link opens the same one. */
function showView(view: CompareView): void {
  window.location.hash = routeHref({ page: 'compare', view })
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
      No measures are published yet. <a :href="routeHref({ page: 'submit', measure: null })">Add the first one</a>.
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
      </div>
      <div v-if="showsResults">
        <div
          v-if="compareState.tool === null"
          class="card empty"
        >
          <strong>Pick a measuring tool first</strong>
          Every tool gives different numbers, so you see one at a time.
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
            @update:model-value="chooseTab"
          />
          <HighestButton
            class="highest-row"
            :tool="tabList.tool"
            :disabled="!canTickHighest(tabList)"
            @tick="tickHighest(tabList)"
          />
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
.highest-row :deep(.hint) {
  margin: 0;
}
.tool-buttons {
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 8px;
  margin: 18px 0;
}
</style>
