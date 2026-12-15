<script setup lang="ts">
/** The lines above the radar on Compare and the headset pages, each shape's own size in its series colour; built by `shapeFigureLines`. */
import type { ShapeFigureLine } from './shapeFigures.ts'
import { useMessages } from '../../i18n/useMessages.ts'

defineProps<{ readonly lines: readonly ShapeFigureLine[] }>()

const words = useMessages().radar.shapeFigures
</script>

<template>
    <ul
        class="shape-figures"
        :aria-label="words.label"
    >
        <li
            v-for="line in lines"
            :key="line.key"
            :class="line.colourClass"
        >
            <span
                class="swatch"
                aria-hidden="true"
            /><span class="shape-name">{{ line.name }}</span>
            <dl>
                <div
                    v-for="figure in line.figures"
                    :key="figure.id"
                    class="figure"
                >
                    <dt>{{ figure.label }}</dt>
                    <dd>{{ figure.value }}</dd>
                </div>
            </dl>
        </li>
    </ul>
</template>

<style scoped>
.shape-figures {
  list-style: none;
  padding: 0;
  margin: 0 0 12px;
  font-size: 13px;
}
.shape-figures li {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  gap: 2px 12px;
  padding: 2px 0;
}
.shape-name {
  font-weight: 600;
}
dl {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 12px;
  margin: 0;
}
.figure {
  display: flex;
  gap: 4px;
}
dt {
  color: var(--muted);
}
dd {
  margin: 0;
  font-variant-numeric: tabular-nums;
}
</style>
