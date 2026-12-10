<script setup lang="ts">
/**
 * A column's header that sorts its table: a click asks for the sort, and the sorted column says
 * its direction to assistive technology and with an arrow.
 */
import { sortDirectionOf, sortMarkOf, type ListSort } from '../lib/listSort.ts'

defineProps<{
    readonly column: {
        readonly id: string
        readonly label: string
        readonly title?: string | undefined
        /** Words are left-aligned; figures are right-aligned. */
        readonly words?: boolean | undefined
    }
    readonly sort: ListSort
}>()
const emit = defineEmits<{ sort: [] }>()
</script>

<template>
    <th
        :class="{ 'text-cell': column.words === true }"
        scope="col"
        :title="column.title"
        :aria-sort="sortDirectionOf(sort, column.id)"
    >
        <button
            type="button"
            @click="emit('sort')"
        >
            {{ column.label }}{{ sortMarkOf(sort, column.id) }}
        </button>
    </th>
</template>
