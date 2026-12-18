<script setup lang="ts">
/**
 * The last step: the answers once more, then the two ways on. "Submit to GitHub" opens the
 * prefilled issue; "Compare only" adds the measure to this tab's tables and radar (see
 * `localMeasures.ts`), then asks where to look at it.
 */
import StyledMessage from '../../components/StyledMessage.vue'
import { code, styledMessage } from '../../components/styledMessage.ts'
import { useMessages } from '../../i18n/useMessages.ts'
import { routeHref } from '../../lib/hashRoute.ts'
import { withdrawCommand } from '../../lib/issueForm.ts'
import KeepMeasureButtons from './KeepMeasureButtons.vue'
import { useDraft } from './draftContext.ts'
import { useReview } from './useReview.ts'

const words = useMessages().addMeasure.review
const withdraw = styledMessage(words.withdraw, { command: code(withdrawCommand) })
const { summary, issue, issueProblem, issueBody, publishIntro, kept, listedHeadset, added, compareOnly, showAdded, startOver } = useReview(useDraft())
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
                <li><StyledMessage v-bind="withdraw" /></li>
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
