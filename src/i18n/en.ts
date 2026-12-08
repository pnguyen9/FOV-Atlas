/** The site's words in English. */

import { formatDegrees } from '../lib/degrees.ts'
import { wordsFor, type Messages } from './messages.ts'

const vrhpDamaged = "The link looks cut off or changed. Copy it again from VR Headset Picker's results page."
const notWimfovResult = 'That is not a WIMFOV result.'

const directionNames: Messages['radar']['directionNames'] = {
  up: 'Up',
  'up-up-left': 'Up-up-left',
  'up-left': 'Up-left',
  'left-up-left': 'Left-up-left',
  left: 'Left',
  'left-down-left': 'Left-down-left',
  'down-left': 'Down-left',
  'down-down-left': 'Down-down-left',
  down: 'Down',
  'down-down-right': 'Down-down-right',
  'down-right': 'Down-right',
  'right-down-right': 'Right-down-right',
  right: 'Right',
  'right-up-right': 'Right-up-right',
  'up-right': 'Up-right',
  'up-up-right': 'Up-up-right',
}
const eyeNames: Messages['radar']['eyeNames'] = { left: 'left', right: 'right' }

export const en: Messages = {
  navigation: {
    home: 'Home',
    measure: 'Measure',
    compare: 'Compare',
    submit: 'Add a measure',
    method: 'How it works',
  },
  addMeasure: {
    stepNames: { 0: 'Tool', 1: 'Values', 2: 'Headset', 3: 'Face fit', 4: 'Setup', 5: 'Review' },
    values: {
      'vrhp-too-long': 'That is longer than any VR Headset Picker link. Paste only the share link.',
      'vrhp-no-results-parameter': "That doesn't look like a VR Headset Picker share link: it should contain “results=”.",
      'vrhp-not-base64url': vrhpDamaged,
      'vrhp-too-short': vrhpDamaged,
      'vrhp-trailing-data': vrhpDamaged,
      'vrhp-unsupported-version': 'This link comes from a version of VR Headset Picker this site cannot read yet.',
      'vrhp-angle-out-of-range': 'The link holds an angle VR Headset Picker cannot record, so it was probably changed.',
      'vrhp-total-out-of-range': 'The link holds a rendered total no headset reaches, so it was probably changed.',
      'vrhp-headset-name-invalid': "The headset name in the link can't be read.",
      'vrhp-headset-id-invalid': "The headset in the link can't be read.",
      'wimfov-edit-link':
        'This is not the read-only link. It may be your private edit link: anyone with it can change or delete your result, and the GitHub issue is public. On your WIMFOV result page, copy the read-only link, the one ending in “?id=…”.',
      'wimfov-not-a-link': 'Paste the read-only link of your WIMFOV result: https://andreasaronsson.com/!apps/wimfov/?id=…',
      'wimfov-link-not-read-only': 'Paste the read-only link of your WIMFOV result.',
      'wimfov-points-invalid': 'Paste the “points” line from your WIMFOV result: two groups of 16 numbers separated by “|”.',
      'wimfov-angle-out-of-range': 'One of the angles is above 180°, which no measure can reach.',
      'wimfov-page-too-large': notWimfovResult,
      'wimfov-page-unrecognised': notWimfovResult,
      'wimfov-page-id-mismatch': notWimfovResult,
      'testhmd-not-a-number': 'Type each angle as a number of degrees, with at most one decimal, such as 102 or 102.5.',
      'testhmd-out-of-range': 'Each angle has to be above 0° and at most 360°.',
    },
    headsetName: {
      tooLong: (maximumLength) => `Keep the name to ${String(maximumLength)} characters at most.`,
      notPlainText: 'Use plain text for the name: letters, digits and punctuation, without < or >.',
    },
    setup: {
      tooLong: (maximumLength) => `Keep it to ${String(maximumLength)} characters at most.`,
      headingLine: 'A line cannot start with #.',
      notPlainText: 'Use plain text: letters, digits and punctuation, without < or >.',
      ipdOutOfRange: (minimum, maximum) =>
        `Between ${String(minimum)} and ${String(maximum)} mm, with at most one decimal, or leave it empty.`,
    },
  },
  ceiling: {
    source: { measured: 'Read while measuring', link: 'From the tool’s link', none: 'Not recorded' },
    cornerMask: { detected: 'corner mask detected', 'not-reported': 'corner mask not reported', unknown: 'corner mask unknown' },
  },
  renderedAverage: {
    valueLabels: {
      leftWidth: 'Width, left eye',
      leftHeight: 'Height, left eye',
      rightWidth: 'Width, right eye',
      rightHeight: 'Height, right eye',
      horizontal: 'Horizontal, both eyes',
      overlap: 'Overlap, both eyes',
      leftEyeLeft: 'Left eye, left edge',
      leftEyeRight: 'Left eye, right edge',
      leftEyeUp: 'Left eye, top edge',
      leftEyeDown: 'Left eye, bottom edge',
      rightEyeLeft: 'Right eye, left edge',
      rightEyeRight: 'Right eye, right edge',
      rightEyeUp: 'Right eye, top edge',
      rightEyeDown: 'Right eye, bottom edge',
      turn: 'Outward turn of each eye’s picture',
    },
    unitDifference: (degrees) => `Headsets of this model differ by up to ${formatDegrees(degrees)}`,
  },
  radar: {
    sceneNames: { void: 'Grid void', room: 'Living room', cockpit: 'Cockpit' },
    directionNames,
    eyeNames,
    dotLabel: (direction, degrees, eye) => {
      const named = `${wordsFor(directionNames, direction)}: ${formatDegrees(degrees)}`
      return eye === undefined ? named : `${named}, ${wordsFor(eyeNames, eye)} eye only`
    },
  },
  headset: {
    head: ['To start, look at the triangle below', 'and hold until its ring fills.'],
    controller: ['To start, point at the triangle below', 'and pull the trigger.'],
    'no-press': ['No trigger pull has reached this page.', 'To answer with your head instead,', 'look at the downward arrow below the dot and hold.'],
  },
}
