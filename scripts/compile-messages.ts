/**
 * Compiles `messages/*.json` into the modules of `src/i18n/generated/`, run with Node's type
 * stripping from the repository root after changing a message file:
 *
 *   npm run messages
 */

import { compileMessages } from '../src/i18n/compile/compileMessages.ts'
import { sectionsLoadedByPages } from '../src/i18n/pageSections.ts'
import { readMessageSources, sourceLanguage, writeGeneratedModules } from './messageFiles.ts'

const root = process.cwd()
const compiled = compileMessages(readMessageSources(root), sourceLanguage, sectionsLoadedByPages)

if (compiled.ok) {
    writeGeneratedModules(root, compiled.value)
    console.log(`Compiled ${compiled.value.map((module) => module.fileName).join(', ')}`)
} else {
    console.error(compiled.problems.join('\n'))
    process.exitCode = 1
}
