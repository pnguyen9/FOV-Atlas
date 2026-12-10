<script setup lang="ts">
import { computed } from 'vue'
import MeasurePreview from '../../components/MeasurePreview.vue'
import { useMessages } from '../../i18n/useMessages.ts'
import { valuesOf } from '../../lib/measureDraft.ts'
import { valuesProblemWords } from './draftProblemWords.ts'
import { useDraft } from './draftContext.ts'

const draft = useDraft()
const messages = useMessages()
const words = messages.addMeasure.valuesStep
/** What each field takes, the same in every language: the tools' links and points, and numbers with a decimal point as the form reads them. */
const examples = {
    vrhpLink: 'https://vrheadsetpicker.com/measure-your-fov/results?results=…',
    wimfovLink: 'https://andreasaronsson.com/!apps/wimfov/?id=…',
    wimfovPoints: '"points":"38,50,50,40,…|39,41,50,49,…"',
    testHmdHorizontal: '102.5',
    testHmdVertical: '96',
}

const result = computed(() => valuesOf(draft))
const values = computed(() => (result.value.ok ? result.value.values : null))
const message = computed(() => (result.value.ok ? null : valuesProblemWords(messages.addMeasure, result.value.problem)))

const vrhpRows = computed(() => {
    if (values.value?.kind !== 'vrhp') return []
    const { left, right } = values.value.measure

    return [
        { eye: 'left', angles: left },
        { eye: 'right', angles: right },
    ] as const
})
/** What the link was read as, naming the headset when the link names one. */
const vrhpRead = computed(() => {
    if (values.value?.kind !== 'vrhp') return ''
    const headset = values.value.measure.headsetName

    return headset === '' ? words.vrhp.read : words.vrhp.readNamed({ headset })
})
</script>

<template>
    <div>
        <template v-if="draft.tool === 'vrhp'">
            <h2>{{ words.vrhp.heading }}</h2>
            <p class="muted">
                {{ words.vrhp.intro }}
            </p>
            <label class="field">
                <span class="field-label">{{ words.vrhp.label }}</span>
                <textarea
                    v-model="draft.vrhpLink"
                    rows="3"
                    spellcheck="false"
                    autocomplete="off"
                    :placeholder="examples.vrhpLink"
                />
            </label>
            <template v-if="values?.kind === 'vrhp'">
                <p class="success">
                    {{ vrhpRead }}
                </p>
                <div class="table-wrap">
                    <table>
                        <caption class="small muted">
                            {{ words.vrhp.caption }}
                        </caption>
                        <thead>
                            <tr>
                                <th scope="col">
                                    {{ words.vrhp.columns.eye }}
                                </th><th scope="col">
                                    {{ words.vrhp.columns.temporal }}
                                </th><th scope="col">
                                    {{ words.vrhp.columns.nasal }}
                                </th><th scope="col">
                                    {{ words.vrhp.columns.up }}
                                </th><th scope="col">
                                    {{ words.vrhp.columns.down }}
                                </th><th scope="col">
                                    {{ words.vrhp.columns.diagonal }}
                                </th>
                            </tr>
                        </thead>
                        <tbody>
                            <tr
                                v-for="row in vrhpRows"
                                :key="row.eye"
                            >
                                <th scope="row">
                                    {{ words.vrhp.eyes[row.eye] }}
                                </th>
                                <td>{{ row.angles.temporal }}</td>
                                <td>{{ row.angles.nasal }}</td>
                                <td>{{ row.angles.up }}</td>
                                <td>{{ row.angles.down }}</td>
                                <td>{{ row.angles.diagonal }}</td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </template>
        </template>

        <template v-else-if="draft.tool === 'wimfov'">
            <h2>{{ words.wimfov.heading }}</h2>
            <fieldset class="choice-row">
                <legend class="field-label">
                    {{ words.wimfov.inputQuestion }}
                </legend>
                <label><input
                    v-model="draft.wimfovInput"
                    type="radio"
                    name="wimfov-input"
                    value="link"
                > {{ words.wimfov.inputs.link }}</label>
                <label><input
                    v-model="draft.wimfovInput"
                    type="radio"
                    name="wimfov-input"
                    value="points"
                > {{ words.wimfov.inputs.points }}</label>
            </fieldset>
            <template v-if="draft.wimfovInput === 'link'">
                <p class="muted">
                    {{ words.wimfov.linkIntro }}
                </p>
                <label class="field">
                    <span class="field-label">{{ words.wimfov.linkLabel }}</span>
                    <input
                        v-model="draft.wimfovLink"
                        type="url"
                        spellcheck="false"
                        autocomplete="off"
                        :placeholder="examples.wimfovLink"
                    >
                </label>
                <p
                    v-if="values?.kind === 'wimfov-link'"
                    class="success"
                >
                    {{ words.wimfov.linkAccepted }}
                </p>
            </template>
            <template v-else>
                <p class="muted">
                    {{ words.wimfov.pointsIntro }}
                </p>
                <label class="field">
                    <span class="field-label">{{ words.wimfov.pointsLabel }}</span>
                    <textarea
                        v-model="draft.wimfovPoints"
                        rows="3"
                        spellcheck="false"
                        autocomplete="off"
                        :placeholder="examples.wimfovPoints"
                    />
                </label>
                <MeasurePreview
                    v-if="values?.kind === 'wimfov-points'"
                    :measures="values.measures"
                />
            </template>
        </template>

        <template v-else-if="draft.tool === 'testhmd'">
            <h2>{{ words.testhmd.heading }}</h2>
            <p class="muted">
                {{ words.testhmd.intro }}
            </p>
            <div class="inline-fields">
                <label class="field">
                    <span class="field-label">{{ words.testhmd.horizontal }}</span>
                    <input
                        v-model="draft.testHmdHorizontal"
                        type="text"
                        inputmode="decimal"
                        autocomplete="off"
                        :placeholder="examples.testHmdHorizontal"
                    >
                </label>
                <label class="field">
                    <span class="field-label">{{ words.testhmd.vertical }}</span>
                    <input
                        v-model="draft.testHmdVertical"
                        type="text"
                        inputmode="decimal"
                        autocomplete="off"
                        :placeholder="examples.testHmdVertical"
                    >
                </label>
            </div>
        </template>

        <p
            v-if="message !== null"
            class="problem"
            role="status"
        >
            {{ message }}
        </p>
    </div>
</template>

<style scoped>
.table-wrap {
  overflow-x: auto;
}
table {
  border-collapse: collapse;
  width: 100%;
  font-size: 14px;
}
caption {
  text-align: left;
  padding-bottom: 6px;
}
th,
td {
  padding: 6px 10px;
  text-align: right;
  border-bottom: 1px solid var(--border);
  white-space: nowrap;
}
th:first-child {
  text-align: left;
}
thead th {
  font-size: 12px;
  color: var(--muted);
  font-weight: 600;
}
</style>
