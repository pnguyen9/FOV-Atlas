<script setup lang="ts">
/** Compare's template and wiring; its logic is in `useComparePresenter`. */
import { computed } from 'vue'
import CompareTable from './compare/CompareTable.vue'
import ShapeFigureLines from './radar/ShapeFigureLines.vue'
import { useComparePresenter } from './compare/useComparePresenter.ts'
import { useDataIndex } from './dataIndex.ts'
import HighestButton from './measures/HighestButton.vue'
import MeasureListSection from './measures/MeasureListSection.vue'
import DataIndexState from '../components/DataIndexState.vue'
import FilterPanel from '../components/FilterPanel.vue'
import MatchCount from '../components/MatchCount.vue'
import LinkInMessage from '../components/LinkInMessage.vue'
import RadarOptions from '../components/radar/RadarOptions.vue'
import RadarPanel from '../components/radar/RadarPanel.vue'
import SegmentedControl from '../components/SegmentedControl.vue'
import { swatchClassOf } from '../components/seriesColour.ts'
import { wordsFor } from '../i18n/messages.ts'
import { aroundValue } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import { routeHref, type CompareView } from '../lib/hashRoute.ts'
import { toolNameOf, tools, type Tool } from '../lib/submission.ts'
import { useCompareState } from '../state/compareState.ts'
import { useNavigate } from '../state/route.ts'

const props = withDefaults(defineProps<{ readonly view?: CompareView }>(), { view: 'table' })

const index = useDataIndex()
const navigate = useNavigate()
const messages = useMessages()
const words = messages.compare
const toolWords = messages.toolPage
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
    shapeFigures,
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
    loadOlderTab,
    shownEntries,
    tickHighest,
    canTickHighest,
} = useComparePresenter({ index, view: () => props.view })

const toolOptions = tools.map((tool) => ({ value: tool, label: toolNameOf(tool) }))
const views: readonly CompareView[] = ['table', 'radar']
const viewOptions = views.map((value) => ({ value, label: wordsFor(words.views, value) }))

const nothingPublished = aroundValue((link) => words.nothingPublished({ link }))
/** The ticked headsets, cut around their count, which the template shows in bold. */
const selected = computed(() => aroundValue((count) => words.selected({ count, names: pickedNames.value })))

/** The view lives in the address, so a reload or a shared link opens the same one. */
function showView(view: CompareView): void {
    navigate({ page: 'compare', view })
}
</script>

<template>
    <div>
        <h1>{{ words.heading }}</h1>
        <p class="muted">
            {{ view === 'radar' ? words.introRadar : words.introTable }}
        </p>
        <div class="toolbar">
            <div class="control-group">
                <div class="field-label">
                    {{ toolWords.tool }}
                </div>
                <SegmentedControl
                    :model-value="compareState.tool ?? ''"
                    :label="toolWords.tool"
                    :options="toolOptions"
                    @update:model-value="(tool) => chooseTool(tool as Tool)"
                />
            </div>
            <div class="control-group">
                <div class="field-label">
                    {{ words.showAs }}
                </div>
                <SegmentedControl
                    :model-value="view"
                    :label="words.showAs"
                    :options="viewOptions"
                    @update:model-value="showView"
                />
            </div>
        </div>
        <DataIndexState :loaded="index" />
        <p
            v-if="index?.ok === true && !publishedAnything"
            class="note"
        >
            <LinkInMessage
                :message="nothingPublished"
                :href="routeHref({ page: 'submit', measure: null })"
                :label="toolWords.addFirst"
            />
        </p>
        <div
            v-if="index?.ok === true"
            class="side-layout"
        >
            <div>
                <section
                    v-if="view === 'radar' && compareState.tool !== null && showsResults"
                    class="card"
                    :aria-label="toolWords.radarOptions"
                >
                    <div class="control-group">
                        <div class="field-label">
                            {{ words.headsets }}
                        </div>
                        <div
                            v-if="headsetChoices.length > 0"
                            class="chips"
                            role="group"
                            :aria-label="words.headsetsOnRadar"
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
                                    :class="swatchClassOf(choice.slot)"
                                />{{ choice.name }}
                            </button>
                        </div>
                        <p
                            v-else
                            class="small muted"
                        >
                            {{ words.noHeadset({ tool: toolNameOf(compareState.tool) }) }}
                        </p>
                    </div>
                    <RadarOptions :tool="compareState.tool" />
                </section>
                <FilterPanel
                    v-if="publishedAnything"
                    v-model:filters="compareState.filters"
                >
                    <MatchCount :counts="filterCounts" />
                </FilterPanel>
            </div>
            <div v-if="showsResults">
                <div
                    v-if="compareState.tool === null"
                    class="card empty"
                >
                    <strong>{{ words.pickToolFirst }}</strong>
                    {{ words.oneToolAtATime }}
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
                    <a :href="routeHref({ page: 'method', section: null })">{{ words.whyApart }}</a>
                </div>
                <p
                    v-else-if="!ready"
                    class="muted"
                >
                    {{ toolWords.loading({ tool: toolNameOf(compareState.tool) }) }}
                </p>
                <template v-else-if="view === 'table'">
                    <CompareTable
                        :tool="compareState.tool"
                        :rows="rows"
                        :measure-rows="measureRows"
                        :full="full"
                    />
                    <p
                        v-if="rows.length === 0 && publishedAnything"
                        class="small muted"
                    >
                        {{ words.noneForTool({ tool: toolNameOf(compareState.tool) }) }}
                    </p>
                    <div
                        v-if="compareState.picks.length > 0"
                        class="pick-bar"
                    >
                        <span class="names">{{ selected.before }}<strong>{{ compareState.picks.length }}</strong>{{ selected.after }}</span>
                        <button
                            type="button"
                            class="button"
                            @click="showView('radar')"
                        >
                            {{ words.showOnRadar }}
                        </button>
                        <button
                            type="button"
                            class="button ghost"
                            @click="keepHeadsets(() => false)"
                        >
                            {{ words.clear }}
                        </button>
                    </div>
                </template>
                <template v-else>
                    <ShapeFigureLines
                        v-if="shapeFigures.length > 0"
                        :lines="shapeFigures"
                    />
                    <RadarPanel
                        :series="radarSeries"
                        :tool="compareState.tool"
                        :empty-text="words.radarEmpty"
                    />
                </template>
                <section
                    v-if="ready && openTab !== null && tabList !== undefined"
                    class="picked-measures"
                    aria-labelledby="picked-measures-heading"
                >
                    <h2 id="picked-measures-heading">
                        {{ words.measuresCompared }}
                    </h2>
                    <p class="small muted">
                        {{ words.measuresComparedHint }}
                    </p>
                    <SegmentedControl
                        :model-value="openTab"
                        :label="words.headsetTabs"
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
                        @older="loadOlderTab"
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
