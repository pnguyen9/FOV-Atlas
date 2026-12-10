/**
 * What the visitor chose on the contributor pages: the soft filters and the order of the tables.
 * The app root creates one for the visit and provides it, so going to a headset page and back finds
 * the tables as they were left. It is apart from Compare's choices, so filtering one person's
 * measures leaves Compare and the headset pages as they were.
 */

import { provide, reactive, type InjectionKey } from 'vue'
import { injectProvided } from './provided.ts'
import { noFilters, type FilterChoices } from '../lib/fovStats.ts'
import { unsorted, type ListSort } from '../lib/listSort.ts'

export interface ContributorChoices {
    filters: FilterChoices
    /** One order for every tool's table; a column a tool's table lacks keeps that table's own order. */
    sort: ListSort
}

export const createContributorState = (): ContributorChoices => reactive<ContributorChoices>({ filters: noFilters(), sort: unsorted })

export const contributorStateKey: InjectionKey<ContributorChoices> = Symbol('contributor state')

/** Shares `state` with every component below the caller's. */
export function provideContributorState(state: ContributorChoices): void {
    provide(contributorStateKey, state)
}

export function useContributorState(): ContributorChoices {
    return injectProvided(contributorStateKey, 'contributor state')
}
