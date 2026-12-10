/**
 * The words the site shows a visitor, one object per language, compiled from `messages/*.json`
 * into `generated/` (`npm run messages`). The library returns codes and numbers; the pages and
 * components turn them into words through the provided messages (see `useMessages.ts`). A sentence
 * with a value in it is a function of one object of named values, so each language words the
 * whole sentence its own way.
 */

import { ownField } from '../lib/json.ts'
import type { Messages } from './generated/messageTypes.ts'

export type { Messages }
export type AddMeasureMessages = Messages['addMeasure']
export type MeasureMessages = Messages['measure']

/**
 * The words `record` holds for `key`, read as its own property so no key can reach the prototype.
 * Script code on the i18n and presentation side picks words by code through this function;
 * templates index a messages record directly with a key of its typed union; src/lib, which never
 * imports i18n, words its own codes with a `switch` exhaustive over the union; and a message whose
 * select parameter takes the code itself (`eye` in dotLabelOneEye, directionsDoneForEye and
 * leftOutDirection) is passed the code straight.
 */
export function wordsFor<Key extends string>(record: Readonly<Record<Key, string>>, key: Key): string {
    const words = ownField(record, key)

    return typeof words === 'string' ? words : key
}
