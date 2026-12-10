import { flushPromises, type DOMWrapper, type VueWrapper } from '@vue/test-utils'

/** The first element matching `selector`, a button by default, whose text is `text`. */
export const findButton = (wrapper: VueWrapper, text: string, selector = 'button'): DOMWrapper<Element> | undefined =>
    wrapper.findAll(selector).find((candidate) => candidate.text() === text)

/** As `findButton`, failing the test when there is no such button. */
export function buttonNamed(wrapper: VueWrapper, text: string, selector = 'button'): DOMWrapper<Element> {
    const button = findButton(wrapper, text, selector)

    if (button === undefined) throw new Error(`no ${text} button`)
    return button
}

/** Clicks the button reading `text`, then waits for what the click loads. */
export async function clickButton(wrapper: VueWrapper, text: string, selector = 'button'): Promise<void> {
    await buttonNamed(wrapper, text, selector).trigger('click')
    await flushPromises()
}
