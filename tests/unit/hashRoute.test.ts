// @vitest-environment jsdom
import { describe, expect, it } from 'vitest'
import { defineComponent, h, nextTick } from 'vue'
import { mount } from '@vue/test-utils'
import { navigationPageOf, parseRoute, routeHref, useHashRoute, type HashSource, type Route } from '../../src/lib/hashRoute'

describe('parseRoute', () => {
  it.each([
    ['', { page: 'home' }],
    ['#', { page: 'home' }],
    ['#home', { page: 'home' }],
    ['#compare', { page: 'compare', view: 'table' }],
    ['#compare/radar', { page: 'compare', view: 'radar' }],
    ['#submit?measure=eyJmb3JtYXQiOjF9', { page: 'submit', measure: 'eyJmb3JtYXQiOjF9' }],
    ['#compare?measure=eyJmb3JtYXQiOjF9', { page: 'submit', measure: 'eyJmb3JtYXQiOjF9' }],
    ['#submit', { page: 'submit', measure: null }],
    ['#measure', { page: 'measure' }],
    ['method', { page: 'method', section: null }],
    ['#method/credits', { page: 'method', section: 'credits' }],
    ['#method/highest', { page: 'method', section: 'highest' }],
    ['#headset/bigscreen-beyond-2', { page: 'headset', headset: 'bigscreen-beyond-2' }],
    ['#headset/bigscreen-beyond-2/wimfov/12', { page: 'headset', headset: 'bigscreen-beyond-2', measure: { tool: 'wimfov', issue: 12 } }],
    ['#contributor/Lens-Fox', { page: 'contributor', login: 'Lens-Fox' }],
    [`#contributor/${'a'.repeat(39)}`, { page: 'contributor', login: 'a'.repeat(39) }],
  ])('reads %j', (hash, expected) => {
    expect(parseRoute(hash)).toEqual(expected)
  })

  it.each([
    ['an unknown page', '#settings'],
    ['a page with an argument it does not take', '#compare/list'],
    ['the radar with a path after it', '#compare/radar/x'],
    ['a page with a section it does not have', '#submit/credits'],
    ['the measure page with an argument', '#measure/start'],
    ['an unknown section', '#method/history'],
    ['a compare query without a measure', '#compare?other=1'],
    ['a legacy measure link with a second parameter', '#compare?measure=abc&x=1'],
    ['a compare query with a second parameter', '#submit?measure=abc&x=1'],
    ['a headset page without a headset', '#headset'],
    ['a headset page with an empty headset', '#headset/'],
    ['a malformed headset id', '#headset/Beyond 2'],
    ['a headset id with a path after it', '#headset/bigscreen-beyond-2/x'],
    ['a ticked measure of an unknown tool', '#headset/bigscreen-beyond-2/hmdq/12'],
    ['a ticked measure without an issue', '#headset/bigscreen-beyond-2/wimfov'],
    ['a ticked measure with issue zero', '#headset/bigscreen-beyond-2/wimfov/0'],
    ['a ticked measure with a padded issue', '#headset/bigscreen-beyond-2/wimfov/012'],
    ['a ticked measure with an issue far too large', '#headset/bigscreen-beyond-2/wimfov/1234567890'],
    ['a ticked measure with a path after it', '#headset/bigscreen-beyond-2/wimfov/12/x'],
    ['a contributor page without a login', '#contributor'],
    ['a contributor page with an empty login', '#contributor/'],
    ['a login with a space', '#contributor/lens fox'],
    ['a login starting with a hyphen', '#contributor/-lens'],
    ['a login longer than GitHub allows', `#contributor/${'a'.repeat(40)}`],
    ['a login with a path after it', '#contributor/lens-fox/x'],
    ['an address far too long', `#submit?measure=${'a'.repeat(20_000)}`],
  ])('refuses %s', (_description, hash) => {
    expect(parseRoute(hash)).toEqual({ page: 'not-found' })
  })
})

describe('routeHref', () => {
  it.each<[Route, string]>([
    [{ page: 'home' }, '#home'],
    [{ page: 'submit', measure: null }, '#submit'],
    [{ page: 'method', section: null }, '#method'],
    [{ page: 'method', section: 'credits' }, '#method/credits'],
    [{ page: 'compare', view: 'table' }, '#compare'],
    [{ page: 'compare', view: 'radar' }, '#compare/radar'],
    [{ page: 'submit', measure: 'abc-_' }, '#submit?measure=abc-_'],
    [{ page: 'headset', headset: 'meta-quest-3' }, '#headset/meta-quest-3'],
    [{ page: 'headset', headset: 'meta-quest-3', measure: { tool: 'atlas', issue: 7 } }, '#headset/meta-quest-3/atlas/7'],
    [{ page: 'contributor', login: 'Lens-Fox' }, '#contributor/Lens-Fox'],
    [{ page: 'not-found' }, '#home'],
  ])('links %j to %s', (route, href) => {
    expect(routeHref(route)).toBe(href)
  })

  it.each<Route>([
    { page: 'headset', headset: 'pimax-crystal' },
    { page: 'headset', headset: 'pimax-crystal', measure: { tool: 'vrhp', issue: 31 } },
    { page: 'contributor', login: 'quiet-owl' },
    { page: 'submit', measure: 'eyJ2IjoxfQ' },
    { page: 'compare', view: 'radar' },
    { page: 'method', section: 'credits' },
  ])('round-trips %j through parseRoute', (route) => {
    expect(parseRoute(routeHref(route))).toEqual(route)
  })
})

describe('navigationPageOf', () => {
  it('marks Compare for headset and contributor pages and nothing for a missing page', () => {
    expect(navigationPageOf({ page: 'headset', headset: 'htc-vive' })).toBe('compare')
    expect(navigationPageOf({ page: 'contributor', login: 'lens-fox' })).toBe('compare')
    expect(navigationPageOf({ page: 'not-found' })).toBeNull()
    expect(navigationPageOf({ page: 'submit', measure: null })).toBe('submit')
  })
})

describe('useHashRoute', () => {
  function fakeSource(hash: string): HashSource & { listeners: Set<() => void>; location: { hash: string } } {
    const listeners = new Set<() => void>()
    return {
      location: { hash },
      listeners,
      addEventListener: (_type, listener) => listeners.add(listener),
      removeEventListener: (_type, listener) => listeners.delete(listener),
    }
  }

  it('follows the hash until the component unmounts', async () => {
    const source = fakeSource('#method')
    const Probe = defineComponent({
      setup() {
        const route = useHashRoute(source)
        return () => h('p', route.value.page)
      },
    })
    const wrapper = mount(Probe)
    expect(wrapper.text()).toBe('method')
    source.location.hash = '#compare'
    for (const listener of source.listeners) listener()
    await nextTick()
    expect(wrapper.text()).toBe('compare')
    wrapper.unmount()
    expect(source.listeners.size).toBe(0)
  })
})
