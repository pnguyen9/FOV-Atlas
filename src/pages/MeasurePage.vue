<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { formatDegrees } from '../lib/degrees.ts'
import { wordsFor } from '../i18n/messages.ts'
import { aroundValue, leftOutSentence } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import LinkInMessage from '../components/LinkInMessage.vue'
import MeasurePreview from '../components/MeasurePreview.vue'
import StyledMessage from '../components/StyledMessage.vue'
import { answerModes } from '../lib/answerTargets.ts'
import { routeHref } from '../lib/hashRoute.ts'
import { finishSteps } from '../lib/measureDraft.ts'
import KeepMeasureButtons from './addMeasure/KeepMeasureButtons.vue'
import StepWizard from './addMeasure/StepWizard.vue'
import { createAccountWords } from './externalSites.ts'
import { answerModeChoicesWords, howItGoesWords } from './measure/measurePageWords.ts'
import { useMeasureRun } from './measure/useMeasureRun.ts'

const words = useMessages().measure
const canvas = useTemplateRef<HTMLCanvasElement>('canvas')
const {
    availability,
    phase,
    choice,
    mode,
    keptNow,
    progress,
    noPressArrived,
    choiceOptions,
    renderedRows,
    cornerMask,
    leftOut,
    start,
    stop,
    discard,
} = useMeasureRun({ canvas: () => canvas.value })

const progressWords = computed(() => {
    const current = progress.value

    if (current.kind === 'waiting') return words.putOn

    if (current.kind === 'ready') return wordsFor(words.ready, current.mode)
    return current.eye === null ? words.directionsDone(current) : words.directionsDoneForEye({ ...current, eye: current.eye })
})

const howItGoes = howItGoesWords(words)
const createAccount = createAccountWords(words.finish.createAccount, words.finish.createAccountLink)
const cornerMaskLine = aroundValue((state) => words.results.cornerMask({ state }))
const otherTool = aroundValue((link) => words.otherTool({ link }))
const answerModeChoices = answerModeChoicesWords(words)
</script>

<template>
    <div>
        <canvas
            ref="canvas"
            hidden
        />
        <template v-if="phase.kind === 'finishing'">
            <h1>{{ words.finish.heading }}</h1>
            <p class="muted">
                {{ words.finish.intro }}
                <a
                    class="button ghost"
                    :href="routeHref({ page: 'submit', measure: null })"
                    @click="discard"
                >{{ words.finish.discard }}</a>
            </p>
            <div class="note">
                {{ words.finish.account }}
                <StyledMessage v-bind="createAccount" />
            </div>
            <section
                v-if="keptNow !== null"
                class="card keep-now"
            >
                <h2>{{ words.finish.keepHeading }}</h2>
                <p class="small muted">
                    {{ words.finish.keepIntro }}
                </p>
                <KeepMeasureButtons :submission="keptNow" />
            </section>
            <p
                v-if="leftOut.length > 0"
                class="note"
            >
                {{ leftOutSentence(words, leftOut) }}
            </p>
            <div class="results">
                <section class="card">
                    <h2>{{ words.results.sawHeading }}</h2>
                    <MeasurePreview :measures="phase.measure.measures" />
                </section>
                <section class="card">
                    <h2>{{ words.results.drawsHeading }}</h2>
                    <p class="small muted">
                        {{ words.results.drawsIntro }}
                    </p>
                    <div class="table-wrap">
                        <table>
                            <thead>
                                <tr>
                                    <th>{{ words.results.columns.eye }}</th>
                                    <th>{{ words.results.columns.ear }}</th>
                                    <th>{{ words.results.columns.nose }}</th>
                                    <th>{{ words.results.columns.up }}</th>
                                    <th>{{ words.results.columns.down }}</th>
                                </tr>
                            </thead>
                            <tbody>
                                <tr
                                    v-for="row in renderedRows"
                                    :key="row.eye"
                                >
                                    <td>{{ words.renderedEyeNames[row.eye] }}</td>
                                    <td>{{ formatDegrees(row.ear) }}</td>
                                    <td>{{ formatDegrees(row.nose) }}</td>
                                    <td>{{ formatDegrees(row.up) }}</td>
                                    <td>{{ formatDegrees(row.down) }}</td>
                                </tr>
                            </tbody>
                        </table>
                    </div>
                    <p class="small">
                        {{ cornerMaskLine.before }}<b>{{ words.results.cornerMaskStates[cornerMask] }}</b>{{ cornerMaskLine.after }}
                    </p>
                    <p class="small muted">
                        {{ words.results.cornerMaskIntro }}
                        <template v-if="cornerMask === 'unknown'">
                            {{ words.results.cornerMaskUnknown }}
                        </template>
                    </p>
                </section>
            </div>
            <StepWizard :step-indices="finishSteps" />
        </template>

        <template v-else>
            <h1>{{ words.heading }}</h1>
            <div class="columns">
                <section class="card">
                    <h2>{{ words.howItGoes.heading }}</h2>
                    <ol>
                        <li>{{ words.howItGoes.where }}</li>
                        <li>
                            <StyledMessage v-bind="howItGoes.choose" />
                        </li>
                        <li>
                            <StyledMessage v-bind="howItGoes.putOn" />
                        </li>
                        <li>{{ words.howItGoes.line }}</li>
                        <li>
                            <StyledMessage v-bind="howItGoes.answer" />
                        </li>
                        <li>{{ words.howItGoes.jumps }}</li>
                        <li>{{ words.howItGoes.eyes }}</li>
                    </ol>
                    <p>{{ words.howItGoes.background }}</p>
                    <p class="note">
                        {{ words.howItGoes.backgroundCaveat }}
                    </p>
                    <p class="small muted">
                        {{ words.howItGoes.rendered }}
                    </p>
                </section>
                <section class="card">
                    <h2>{{ words.start.heading }}</h2>
                    <p
                        v-if="availability === 'checking'"
                        class="muted"
                    >
                        {{ words.start.checking }}
                    </p>
                    <template v-else-if="availability === 'no-webxr'">
                        <p>{{ words.start.noWebxr }}</p>
                        <p class="muted">
                            {{ words.start.noWebxrHelp }}
                        </p>
                    </template>
                    <template v-else-if="availability === 'no-headset'">
                        <p>{{ words.start.noHeadset }}</p>
                        <p class="muted">
                            {{ words.start.noHeadsetHelp }}
                        </p>
                    </template>
                    <template v-else-if="phase.kind === 'measuring'">
                        <p role="status">
                            {{ progressWords }}
                        </p>
                        <p
                            v-if="noPressArrived"
                            class="problem"
                            role="alert"
                        >
                            {{ words.noPress }}
                        </p>
                        <button
                            type="button"
                            class="button ghost"
                            @click="stop"
                        >
                            {{ words.start.stop }}
                        </button>
                    </template>
                    <template v-else>
                        <fieldset class="step-fieldset">
                            <legend class="field-label">
                                {{ words.start.answerModeLegend }}
                            </legend>
                            <label
                                v-for="answerMode in answerModes"
                                :key="answerMode"
                                class="choice-line"
                            >
                                <input
                                    v-model="mode"
                                    type="radio"
                                    name="answer-mode"
                                    :value="answerMode"
                                >
                                {{ answerModeChoices[answerMode].before }}<b>{{ answerModeChoices[answerMode].label }}</b>{{
                                    answerModeChoices[answerMode].after
                                }}
                            </label>
                        </fieldset>
                        <fieldset class="step-fieldset">
                            <legend class="field-label">
                                {{ words.start.directionLegend }}
                            </legend>
                            <label
                                v-for="option in choiceOptions"
                                :key="option.value"
                                class="choice-line"
                            >
                                <input
                                    v-model="choice"
                                    type="radio"
                                    name="direction-choice"
                                    :value="option.value"
                                >
                                {{ words.directionChoice(option) }}
                            </label>
                        </fieldset>
                        <p
                            v-if="phase.kind === 'stopped'"
                            class="problem"
                            role="status"
                        >
                            {{ words.start.stopped }}
                        </p>
                        <p
                            v-else-if="phase.kind === 'failed'"
                            class="problem"
                            role="status"
                        >
                            {{ words.failures[phase.reason] }}
                        </p>
                        <button
                            type="button"
                            class="button"
                            @click="start"
                        >
                            {{ words.start.button }}
                        </button>
                    </template>
                </section>
            </div>
            <p class="small muted">
                <LinkInMessage
                    :message="otherTool"
                    :href="routeHref({ page: 'submit', measure: null })"
                    :label="words.otherToolLink"
                />
            </p>
        </template>
    </div>
</template>

<style scoped>
.columns,
.results {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;
  align-items: start;
  margin: 16px 0;
}
@media (max-width: 820px) {
  .columns,
  .results {
    grid-template-columns: minmax(0, 1fr);
  }
}
.choice-line {
  display: block;
  margin: 4px 0;
}
.keep-now {
  margin: 16px 0;
}
</style>
