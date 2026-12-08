/** The published index (see `submissionStore.ts`), loaded when a page that lists measures opens. */

import { onMounted, ref, type Ref } from 'vue'
import type { Loaded } from '../lib/publishedFiles.ts'
import type { DataIndex } from '../lib/submissionStore.ts'
import { useDataSource } from '../state/dataSource.ts'

/** Null while loading. */
export function useDataIndex(): Readonly<Ref<Loaded<DataIndex> | null>> {
  const { loadIndex } = useDataSource()
  const index = ref<Loaded<DataIndex> | null>(null)
  onMounted(async () => {
    index.value = await loadIndex()
  })
  return index
}
