import { describe, expect, it } from 'vitest'
import { compileMessages } from '../../src/i18n/compile/compileMessages'
import { readGeneratedModules, readMessageSources, sourceLanguage } from '../../scripts/messageFiles'

describe('the generated messages', () => {
  it('are what messages/*.json compile to; run `npm run messages` after changing a message file', () => {
    const root = process.cwd()
    const compiled = compileMessages(readMessageSources(root), sourceLanguage)
    expect(compiled.ok ? [] : compiled.problems).toEqual([])
    const expected = compiled.ok ? compiled.value : []
    expect(readGeneratedModules(root)).toEqual([...expected].sort((first, second) => first.fileName.localeCompare(second.fileName)))
  })
})
