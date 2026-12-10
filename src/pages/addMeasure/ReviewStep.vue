<script setup lang="ts">
/**
 * The last step: the answers once more, then the two ways on. "Submit to GitHub" opens the
 * prefilled issue; "Compare only" adds the measure to this tab's tables and radar (see
 * `localMeasures.ts`), then asks where to look at it.
 */
import { computed, inject, ref } from 'vue'
import { aroundValue } from '../../i18n/sentences.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { otherHeadset } from '../../lib/headsets.ts'
import { renderIssueBody, withdrawCommand } from '../../lib/issueForm.ts'
import { issueOf, keptMeasureOf } from '../../lib/measureDraft.ts'
import KeepMeasureButtons from './KeepMeasureButtons.vue'
import { startOverKey, useDraft } from './draftContext.ts'
import { issueProblemWords } from './draftProblemWords.ts'
import { summaryRows } from './reviewSummary.ts'
import { useLocalMeasures } from '../../state/localMeasures.ts'

const draft = useDraft()
const messages = useMessages()
const words = messages.addMeasure.review
const withdraw = aroundValue((command) => words.withdraw({ command }))
const issue = computed(() => issueOf(draft))
const issueProblem = computed(() => (issue.value.ok ? '' : issueProblemWords(messages.addMeasure, issue.value.error)))
const issueBody = computed(() => (issue.value.ok ? renderIssueBody(issue.value.fields) : ''))
const readsWimfovLater = computed(() => issue.value.ok && issue.value.fields['wimfov-link'] !== '')
const publishIntro = computed(() => (readsWimfovLater.value ? words.publishIntroWimfov : words.publishIntro))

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

const summary = computed(() => summaryRows(messages, draft))
</script>

<template>
    <div>
        <h2>{{ words.heading }}</h2>
        <dl class="summary">
            <div
                v-for="row in summary"
                :key="row.field"
            >
                <dt>{{ row.label }}</dt>
                <dd>{{ row.answer }}</dd>
            </div>
        </dl>
        <h3>{{ words.publishHeading }}</h3>
        <template v-if="issue.ok">
            <p>
                {{ publishIntro }}
            </p>
            <ul class="small">
                <li>{{ words.public }}</li>
                <li>{{ withdraw.before }}<code>{{ withdrawCommand }}</code>{{ withdraw.after }}</li>
                <li>{{ words.edit }}</li>
            </ul>
            <p>
                <a
                    class="button"
                    :href="issue.url"
                    target="_blank"
                    rel="noopener noreferrer"
                >{{ words.openIssue }}</a>
            </p>
            <details>
                <summary class="small muted">
                    {{ words.issueContents }}
                </summary>
                <pre>{{ issueBody }}</pre>
            </details>
        </template>
        <p
            v-else
            class="problem"
            role="status"
        >
            {{ issueProblem }}
        </p>

        <h3>{{ words.compareHeading }}</h3>
        <template v-if="kept.ok">
            <p
                v-if="!listedHeadset"
                class="muted"
            >
                {{ words.compareNeedsListed }}
            </p>
            <template v-else-if="added === null">
                <p class="muted">
                    {{ words.compareIntro }}
                </p>
                <p>
                    <button
                        type="button"
                        class="button"
                        @click="compareOnly"
                    >
                        {{ words.compareButton }}
                    </button>
                </p>
            </template>
            <template v-else>
                <p
                    class="success"
                    role="status"
                >
                    {{ words.added }}
                </p>
                <div class="next-buttons">
                    <button
                        v-if="startOver !== null"
                        type="button"
                        class="button ghost"
                        @click="startOver"
                    >
                        {{ words.addAnother }}
                    </button>
                    <a
                        class="button"
                        :href="routeHref({ page: 'compare', view: 'table' })"
                        @click="showAdded"
                    >{{ words.compareInTable }}</a>
                    <a
                        class="button"
                        :href="routeHref({ page: 'compare', view: 'radar' })"
                        @click="showAdded"
                    >{{ words.compareOnRadar }}</a>
                </div>
            </template>
            <p class="small muted">
                {{ words.keepHint }}
            </p>
            <KeepMeasureButtons :submission="kept.submission" />
        </template>
        <p
            v-else-if="kept.error === 'wimfov-link'"
            class="muted"
        >
            {{ words.wimfovLinkNotKept }}
        </p>
        <p
            v-else
            class="muted"
        >
            {{ words.keepIncomplete }}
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
