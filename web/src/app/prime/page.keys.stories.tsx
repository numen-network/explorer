import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {paging} from '@/lib/paging'
import {ss58Encode} from '@/lib/ss58'
import {acct, chainInfo, HEAD} from '../../../../mock/fixtures.js'
import {all, cardsFit, expectAddressForm, expectPagersFit, expectTimesFit} from '../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../.storybook/page'
import PrimePage from './page'
import {keyChangeEvent, OLD_PRIME, PRIME_KEY, primeCall, primeStory, SINCE_BLOCK, SINCE_ISO, wellKnown} from './page.stories.helpers'

export default {title: 'Pages/Prime/Key changes', ...pageMeta(PrimePage), decorators: [wellKnown]}

const PRIME_ADDR = ss58Encode(PRIME_KEY.id, chainInfo.ss58)
const OLD_PRIME_ADDR = ss58Encode(OLD_PRIME.id, chainInfo.ss58)

const MANY_CHANGES = Array.from({length: 30}, (_, i) => {
    const height = HEAD - 500 - i * 1_000
    const next = i === 0 ? PRIME_KEY : acct(100 + i)
    const old = i === 29 ? OLD_PRIME : acct(101 + i)
    return keyChangeEvent(height, 3, old, next, i === 1 ? null : 1)
})

const itemsIn = (root: HTMLElement) => [...root.querySelectorAll<HTMLElement>('[data-slot=card] > ol > li')]

export const Empty: StoryObj = {
    ...primeStory({
        prime: {since: 0, account: OLD_PRIME},
        keyChanges: [],
        calls: Array.from({length: 4}, (_, i) => primeCall({height: 1_000 + i * 50, pallet: 'Referenda', method: 'cancel', args: {index: i}, origin: OLD_PRIME})),
        searchParams: {tab: 'keys'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        const overview = canvasElement.querySelector<HTMLElement>('[data-slot=prime-overview]')!
        expect(overview).toHaveTextContent('Calls4')
        expect(overview).toHaveTextContent('Key changes0')
        await expect(canvas.getByText('None')).toBeVisible()
    }),
}

export const One: StoryObj = {
    ...primeStory({
        prime: {since: SINCE_BLOCK, account: PRIME_KEY},
        keyChanges: [keyChangeEvent(SINCE_BLOCK, 4, OLD_PRIME, PRIME_KEY, 1, SINCE_ISO)],
        searchParams: {tab: 'keys'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        const items = itemsIn(canvasElement)
        expect(items).toHaveLength(1)
        expect(items[0]).toHaveTextContent('Key changed')
        expect(items[0]).toHaveTextContent('#412,800')
        expect(items[0]).toHaveTextContent('412800-1')
        expect(items[0]).toHaveTextContent('412800-4')
        expect(items[0]).toHaveTextContent(OLD_PRIME_ADDR.slice(0, 12))
        expect(items[0]).toHaveTextContent(PRIME_ADDR.slice(0, 12))
        expect(items[0]).not.toHaveTextContent('🔑')
        expect(items[0].querySelector('svg[viewBox="0 0 56 56"]')).toBeNull()
        expectAddressForm(canvasElement)
        expectTimesFit(canvasElement)
    }),
}

export const Many: StoryObj = {
    ...primeStory({
        prime: {since: MANY_CHANGES[0].block.height, account: PRIME_KEY},
        keyChanges: MANY_CHANGES,
        searchParams: {tab: 'keys'},
    }),
    play: all(cardsFit, async ({canvasElement}) => {
        expectPagersFit(canvasElement)
        const items = itemsIn(canvasElement)
        expect(items).toHaveLength(20)
        const heights = items.map(li => Number(li.querySelector('a[href^="/block/"]')!.getAttribute('href')!.slice('/block/'.length)))
        expect(heights).toEqual(MANY_CHANGES.slice(0, 20).map(e => e.block.height))
        expect(heights[0]).toBeGreaterThan(heights[1])

        // Item 0 has block, extrinsic, and event links; item 1 (dispatched without extrinsic) omits the extrinsic link
        expect(items[0].querySelectorAll('[data-slot=step-link]')).toHaveLength(3)
        expect(items[0].querySelector('a[href^="/extrinsic/"]')).not.toBeNull()
        expect(items[1].querySelectorAll('[data-slot=step-link]')).toHaveLength(2)
        expect(items[1].querySelector('a[href^="/block/"]')).not.toBeNull()
        expect(items[1].querySelector('a[href^="/event/"]')).not.toBeNull()
        expect(items[1].querySelector('a[href^="/extrinsic/"]')).toBeNull()
    }),
}

export const LastPage: StoryObj = {
    ...primeStory({
        prime: {since: MANY_CHANGES[0].block.height, account: PRIME_KEY},
        keyChanges: MANY_CHANGES,
        searchParams: {tab: 'keys', page: lastPage(MANY_CHANGES.length)},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        expectPagersFit(canvasElement)
        expect(itemsIn(canvasElement)).toHaveLength(MANY_CHANGES.length % paging({}).size)
        await expect(canvas.getByRole('link', {name: /page 2$/})).toHaveAttribute('aria-current', 'page')
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...primeStory({
        prime: {since: MANY_CHANGES[0].block.height, account: PRIME_KEY},
        keyChanges: MANY_CHANGES,
        searchParams: {tab: 'keys', page: '99'},
    }),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
