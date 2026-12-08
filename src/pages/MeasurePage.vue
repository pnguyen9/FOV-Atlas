<script setup lang="ts">
import { computed, useTemplateRef } from 'vue'
import { formatDegrees } from '../lib/degrees.ts'
import { wordsFor } from '../i18n/messages.ts'
import { leftOutSentence } from '../i18n/sentences.ts'
import { useMessages } from '../i18n/useMessages.ts'
import MeasurePreview from '../components/MeasurePreview.vue'
import { answerModes } from '../lib/answerTargets.ts'
import { routeHref } from '../lib/hashRoute.ts'
import { finishSteps } from '../lib/measureDraft.ts'
import KeepMeasureButtons from './addMeasure/KeepMeasureButtons.vue'
import StepWizard from './addMeasure/StepWizard.vue'
import { useMeasureRun } from './measure/useMeasureRun.ts'

const messages = useMessages()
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
  maskDetected,
  leftOut,
  start,
  stop,
  discard,
} = useMeasureRun({ canvas: () => canvas.value })

const progressWords = computed(() => {
  const words = messages.measure
  const current = progress.value
  if (current.kind === 'waiting') return words.putOn
  if (current.kind === 'ready') return wordsFor(words.ready, current.mode)
  return current.eye === null ? words.directionsDone(current) : words.directionsDoneForEye({ ...current, eye: current.eye })
})
</script>

<template>
  <div>
    <canvas
      ref="canvas"
      hidden
    />
    <template v-if="phase.kind === 'finishing'">
      <h1>Finish your measure</h1>
      <p class="muted">
        Your measure is done. Answer a few questions, then publish it, or save it without publishing.
        <a
          class="button ghost"
          :href="routeHref({ page: 'submit', measure: null })"
          @click="discard"
        >Discard it</a>
      </p>
      <div class="note">
        Publishing needs a free GitHub account: that is also how you remove your measure later.
        <a
          href="https://github.com/signup"
          target="_blank"
          rel="noopener noreferrer"
        >Create one</a>
        if you don't have one.
      </div>
      <section
        v-if="keptNow !== null"
        class="card keep-now"
      >
        <h2>Save it without publishing</h2>
        <p class="small muted">
          No GitHub account, or not ready yet? Save the measure, now or at any step below, and open it later on “Add a
          measure” to publish it or compare only. It includes every answer you've given so far. Nothing is sent
          anywhere: the link holds the measure after the “#”, a part of the address browsers never send.
        </p>
        <KeepMeasureButtons :submission="keptNow" />
      </section>
      <p
        v-if="leftOut.length > 0"
        class="note"
      >
        {{ leftOutSentence(messages.measure, leftOut) }}
      </p>
      <div class="results">
        <section class="card">
          <h2>What you saw</h2>
          <MeasurePreview :measures="phase.measure.measures" />
        </section>
        <section class="card">
          <h2>What your headset draws</h2>
          <p class="small muted">
            Your headset's rendered field of view: how far it draws the picture for each eye, from straight ahead. It's
            the most you could see, and your measure shows how much of it you actually got.
          </p>
          <div class="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Eye</th>
                  <th>Toward the ear</th>
                  <th>Toward the nose</th>
                  <th>Up</th>
                  <th>Down</th>
                </tr>
              </thead>
              <tbody>
                <tr
                  v-for="row in renderedRows"
                  :key="row.eye"
                >
                  <td>{{ messages.measure.renderedEyeNames[row.eye] }}</td>
                  <td>{{ formatDegrees(row.ear) }}</td>
                  <td>{{ formatDegrees(row.nose) }}</td>
                  <td>{{ formatDegrees(row.up) }}</td>
                  <td>{{ formatDegrees(row.down) }}</td>
                </tr>
              </tbody>
            </table>
          </div>
          <p class="small">
            Corner mask: <b>{{ maskDetected ? 'detected' : 'not reported' }}</b>
          </p>
          <p class="small muted">
            Some headsets leave the corners of each picture dark. When the browser says so, your measure records it.
            <template v-if="!maskDetected">
              “Not reported” means the browser didn't say either way.
            </template>
          </p>
        </section>
      </div>
      <StepWizard :step-indices="finishSteps" />
    </template>

    <template v-else>
      <h1>Measure my field of view</h1>
      <div class="columns">
        <section class="card">
          <h2>How it goes</h2>
          <ol>
            <li>Open this page in your headset's browser, or on a PC in Chrome or Edge with the headset running.</li>
            <li>Choose how you answer, then press <b>Start in the headset</b>.</li>
            <li>
              Put the headset on. Below the dot in the middle is a <b>Start</b> button, a triangle. With <b>Head</b>,
              look at it and hold until its ring fills; with a <b>Controller</b>, point at it and pull the trigger.
              The questions start only then.
            </li>
            <li>A short line appears somewhere toward the edge, across its direction, and stays still. Keep looking at the dot.</li>
            <li>
              Can you see the line? Answer <b>Yes</b> (the tick) or <b>No</b> (the cross); the small arrow further down
              goes back one answer. With <b>Head</b>, turn your head a little toward one and hold until its ring fills.
              With a <b>Controller</b>, point at one and pull the trigger.
            </li>
            <li>The line jumps to a new spot after each answer, halving the gap each time, until it settles on the last spot you can still see.</li>
            <li>The left eye goes first, then the right eye. The other eye's screen stays black meanwhile.</li>
          </ol>
          <p class="small muted">
            The page also reads your headset's rendered field of view, how far it draws the picture for each eye, so you
            can see how much of it you get. Nothing is sent anywhere while you measure.
          </p>
        </section>
        <section class="card">
          <h2>Start</h2>
          <p
            v-if="availability === 'checking'"
            class="muted"
          >
            Checking whether this browser can reach a headset…
          </p>
          <template v-else-if="availability === 'no-webxr'">
            <p>This browser can't reach a VR headset, so the measure can't start here.</p>
            <p class="muted">
              Open this page in your headset's own browser (on a Quest, its Browser app), or on a PC in Chrome or Edge
              while SteamVR or your headset's software is running.
            </p>
          </template>
          <template v-else-if="availability === 'no-headset'">
            <p>This browser can work with VR headsets, but no headset answered.</p>
            <p class="muted">
              Connect your headset and start its software, then reload this page.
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
              {{ messages.measure.noPress }}
            </p>
            <button
              type="button"
              class="button ghost"
              @click="stop"
            >
              Stop
            </button>
          </template>
          <template v-else>
            <fieldset class="step-fieldset">
              <legend class="field-label">
                How you answer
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
                <b>{{ messages.measure.answerModes[answerMode].label }}</b>: {{ messages.measure.answerModes[answerMode].how }}
              </label>
            </fieldset>
            <fieldset class="step-fieldset">
              <legend class="field-label">
                How many directions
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
                {{ messages.measure.directionChoice(option) }}
              </label>
            </fieldset>
            <p
              v-if="phase.kind === 'stopped'"
              class="problem"
              role="status"
            >
              The measure stopped before the end, so nothing was kept. Start again whenever you are ready.
            </p>
            <p
              v-else-if="phase.kind === 'failed'"
              class="problem"
              role="status"
            >
              {{ messages.measure.failures[phase.reason] }}
            </p>
            <button
              type="button"
              class="button"
              @click="start"
            >
              Start in the headset
            </button>
          </template>
        </section>
      </div>
      <p class="small muted">
        Measured with another tool? <a :href="routeHref({ page: 'submit', measure: null })">Add a measure</a> brings its result here.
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
