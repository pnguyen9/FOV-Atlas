<script setup lang="ts">
/**
 * The last step: the answers once more, then the two ways on. "Submit to GitHub" opens the
 * prefilled issue; "Compare only" adds the measure to this tab's tables and radar (see
 * `localMeasures.ts`), then asks where to look at it.
 */
import { computed, inject, ref } from 'vue'
import { headsetName } from '../../components/measureLabels.ts'
import { wordsFor } from '../../i18n/messages.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { otherHeadset } from '../../lib/headsets.ts'
import { renderIssueBody } from '../../lib/issueForm.ts'
import { issueOf, keptMeasureOf, type IssueResult } from '../../lib/measureDraft.ts'
import { toolNameOf } from '../../lib/submission.ts'
import KeepMeasureButtons from './KeepMeasureButtons.vue'
import { startOverKey, useDraft } from './draftContext.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'

const draft = useDraft()
const labels = useMessages().measureLabels
const issue = computed(() => issueOf(draft))
const issueBody = computed(() => (issue.value.ok ? renderIssueBody(issue.value.fields) : ''))
const readsWimfovLater = computed(() => issue.value.ok && issue.value.fields['wimfov-link'] !== '')

const kept = computed(() => keptMeasureOf(draft))
/** A model the catalog lacks has no headset page or Compare row to show the measure in. */
const listedHeadset = computed(() => draft.headset !== otherHeadset)
const startOver = inject(startOverKey, null)
const { addLocalMeasure, compareLocalMeasure } = useLocalMeasures()

/** The number the measure was added under, once added. */
const added = ref<number | null>(null)
function compareOnly(): void {
  if (kept.value.ok) added.value = addLocalMeasure(kept.value.submission)
}
function showAdded(): void {
  if (added.value !== null) compareLocalMeasure(added.value)
}

const yesNo = (value: boolean): string => (value ? 'Yes' : 'No')

const summary = computed(() => {
  const headset = draft.headset === otherHeadset ? `${headsetName(draft)} (not listed yet)` : headsetName(draft)
  return [
    { label: 'Tool', value: draft.tool === null ? '' : toolNameOf(draft.tool) },
    { label: 'Headset', value: headset },
    { label: 'Eyes vs brow', value: draft.eyeDepth === null ? '' : wordsFor(labels.eyeDepths, draft.eyeDepth) },
    { label: 'Nose bridge', value: draft.noseBridge === null ? '' : wordsFor(labels.noseBridges, draft.noseBridge) },
    { label: 'Physically modded', value: yesNo(draft.physicallyModded) },
    { label: 'Driver tuned', value: yesNo(draft.driverTuned) },
    { label: 'Tuning details', value: draft.tuningDetails.trim() },
    { label: 'Gaze', value: draft.gaze === null ? '' : wordsFor(labels.gazes, draft.gaze) },
    { label: 'Lens IPD', value: draft.ipd.trim() === '' ? '' : `${draft.ipd.trim()} mm` },
    { label: 'Facial interface and cushion', value: draft.facialInterface.trim() },
    { label: 'Note', value: draft.note.trim() },
  ].filter((row) => row.value !== '')
})

function problemText(result: IssueResult): string {
  if (result.ok) return ''
  if (result.error === 'url-too-long') return 'This measure is too long for a GitHub link. Shorten the note or the details.'
  if (result.error === 'incomplete') return 'A step above is not complete yet.'
  return `This measure doesn't pass the checks every measure goes through (${result.error}). Go back and check the values.`
}
</script>

<template>
  <div>
    <h2>Review</h2>
    <dl class="summary">
      <div
        v-for="row in summary"
        :key="row.label"
      >
        <dt>{{ row.label }}</dt>
        <dd>{{ row.value }}</dd>
      </div>
    </dl>
    <h3>Publish on GitHub</h3>
    <template v-if="issue.ok">
      <p>
        The button opens a GitHub issue with everything filled in: press “Create” there to publish it.
        <template v-if="readsWimfovLater">
          The values are then read from the WIMFOV link.
        </template>
      </p>
      <ul class="small">
        <li>Everything on the issue is public, and the GitHub name it is posted under is shown next to the measure.</li>
        <li>To remove it later, comment <code>/withdraw</code> on the issue.</li>
        <li>You can edit the issue afterwards; every edit is checked again.</li>
      </ul>
      <p>
        <a
          class="button"
          :href="issue.url"
          target="_blank"
          rel="noopener noreferrer"
        >Open on GitHub ↗</a>
      </p>
      <details>
        <summary class="small muted">
          What the issue will contain
        </summary>
        <pre>{{ issueBody }}</pre>
      </details>
    </template>
    <p
      v-else
      class="problem"
      role="status"
    >
      {{ problemText(issue) }}
    </p>

    <h3>Compare only</h3>
    <template v-if="kept.ok">
      <p
        v-if="!listedHeadset"
        class="muted"
      >
        Compare only needs a headset from the list: an unlisted model has no page or table row to show it in yet.
      </p>
      <template v-else-if="added === null">
        <p class="muted">
          Shows it next to the published measures, marked “you”, without sending it anywhere. It disappears when you
          reload or leave the page.
        </p>
        <p>
          <button
            type="button"
            class="button"
            @click="compareOnly"
          >
            Compare only
          </button>
        </p>
      </template>
      <template v-else>
        <p
          class="success"
          role="status"
        >
          Added. Where next?
        </p>
        <div class="next-buttons">
          <button
            v-if="startOver !== null"
            type="button"
            class="button ghost"
            @click="startOver"
          >
            Add another
          </button>
          <a
            class="button"
            :href="routeHref({ page: 'compare', view: 'table' })"
            @click="showAdded"
          >Compare in a table</a>
          <a
            class="button"
            :href="routeHref({ page: 'compare', view: 'radar' })"
            @click="showAdded"
          >Compare on the radar</a>
        </div>
      </template>
      <p class="small muted">
        To compare it again after a reload, save it, then open it on this page:
      </p>
      <KeepMeasureButtons :submission="kept.submission" />
    </template>
    <p
      v-else-if="kept.error === 'wimfov-link'"
      class="muted"
    >
      This page can't read the values behind a WIMFOV read-only link. To compare only, go back to Values and paste the
      points of the result.
    </p>
    <p
      v-else
      class="muted"
    >
      Complete the steps above to compare only.
    </p>
  </div>
</template>

<style scoped>
.summary {
  display: grid;
  grid-template-columns: minmax(0, max-content) minmax(0, 1fr);
  gap: 6px 16px;
  margin: 0 0 16px;
}
.summary div {
  display: contents;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
  overflow-wrap: anywhere;
}
.next-buttons {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
  margin-bottom: 12px;
}
pre {
  background: var(--surface-2);
  border-radius: 8px;
  padding: 10px;
  overflow-x: auto;
  font-size: 12px;
  white-space: pre-wrap;
  overflow-wrap: anywhere;
}
</style>
