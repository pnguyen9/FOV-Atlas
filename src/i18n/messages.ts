/**
 * The words the site shows a visitor, one object per language. The library returns codes and
 * numbers; the pages and components turn them into words through the provided messages (see
 * `useMessages.ts`). A sentence with a value in it is a function of that value, so each language
 * words the whole sentence its own way.
 */

import type { AnswerMode } from '../lib/answerTargets.ts'
import type { CornerMaskReport } from '../lib/ceiling.ts'
import type { PageName } from '../lib/hashRoute.ts'
import type { ShownValuesProblem, StepIndex } from '../lib/measureDraft.ts'
import type { EyeDirection } from '../lib/measureSession.ts'
import type { RenderedValueName } from '../lib/renderedAverage.ts'
import type { SceneName } from '../lib/scene.ts'
import type { Ceiling, Direction, Eye } from '../lib/submission.ts'
import type { HeadsetText, MeasureFailure } from '../lib/webxrMeasure.ts'

export interface AddMeasureMessages {
  readonly stepNames: Readonly<Record<StepIndex, string>>
  /** Why a pasted link, points or typed totals can't be read. */
  readonly values: Readonly<Record<ShownValuesProblem, string>>
  /** The name typed for a model missing from the catalog. */
  readonly headsetName: {
    readonly tooLong: (maximumLength: number) => string
    readonly notPlainText: string
  }
  /** The optional texts of the Setup step, and the IPD. */
  readonly setup: {
    readonly tooLong: (maximumLength: number) => string
    readonly headingLine: string
    readonly notPlainText: string
    readonly ipdOutOfRange: (minimum: number, maximum: number) => string
  }
}

/** The Measure page, before, during and right after measuring. */
export interface MeasureMessages {
  /** Why a measure couldn't start or didn't finish. */
  readonly failures: Readonly<Record<MeasureFailure, string>>
  /** While the headset hasn't reported anything yet. */
  readonly putOn: string
  /** How to press Start in the headset, for each answer mode. */
  readonly ready: Readonly<Record<AnswerMode, string>>
  readonly directionsDone: (progress: { readonly done: number; readonly total: number }) => string
  readonly directionsDoneForEye: (progress: { readonly done: number; readonly total: number; readonly eye: Eye }) => string
  /** Shown when controller answers were chosen but no trigger pull reaches the page. */
  readonly noPress: string
  /** The choice of answer mode: its name, and how answering goes with it. */
  readonly answerModes: Readonly<Record<AnswerMode, { readonly label: string; readonly how: string }>>
  readonly directionChoice: (estimate: { readonly directionsPerEye: number; readonly minutes: number }) => string
  /** The eye column of the rendered field of view's table. */
  readonly renderedEyeNames: Readonly<Record<Eye, string>>
  /** The directions a finished measure left out because their answers never settled. */
  readonly leftOut: (unsettled: { readonly directions: readonly EyeDirection[] }) => string
}

export interface Messages {
  /** The main navigation's entries. */
  readonly navigation: Readonly<Record<PageName, string>>
  readonly addMeasure: AddMeasureMessages
  /** The list of measures' "Rendered" column. */
  readonly ceiling: {
    readonly source: Readonly<Record<Ceiling['source'], string>>
    readonly cornerMask: Readonly<Record<CornerMaskReport, string>>
  }
  readonly renderedAverage: {
    readonly valueLabels: Readonly<Record<RenderedValueName, string>>
    /** Said of a model whose units report drawing noticeably different pictures. */
    readonly unitDifference: (degrees: number) => string
  }
  readonly radar: {
    readonly sceneNames: Readonly<Record<SceneName, string>>
    /** A direction's name at the start of a dot's label. */
    readonly directionNames: Readonly<Record<Direction, string>>
    /** An eye's name inside a dot's label. */
    readonly eyeNames: Readonly<Record<Eye, string>>
    /** What a pointed-at dot says: the direction and the angle there, and the eye for a one-eye angle. */
    readonly dotLabel: (direction: Direction, degrees: number, eye?: Eye) => string
  }
  /** The headers of a list of measures' own columns, beside the tool's figures. */
  readonly measureList: {
    readonly columns: {
      readonly sender: string
      readonly eyeDepth: string
      readonly noseBridge: string
      readonly tuning: string
      readonly gaze: string
      readonly ipd: string
      readonly rendered: string
      readonly facialInterface: string
    }
  }
  readonly measure: MeasureMessages
  /** Drawn in the headset while measuring. */
  readonly headset: HeadsetText
}

/**
 * The words `record` holds for `key`, read as its own property so no key can reach the prototype.
 * Script code on the i18n and presentation side picks words by code through this function;
 * templates index a messages record directly with a key of its typed union; src/lib, which never
 * imports i18n, words its own codes with a `switch` exhaustive over the union.
 */
export function wordsFor<Key extends string>(record: Readonly<Record<Key, string>>, key: Key): string {
  const words: unknown = Object.getOwnPropertyDescriptor(record, key)?.value
  return typeof words === 'string' ? words : key
}
