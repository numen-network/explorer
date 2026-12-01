import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {all, expectNamedNavs, tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import BlockPage from './page'
import {BUSY, QUIET, detail} from './page.stories.helpers'

export default {title: 'Pages/Block/Tabs', ...pageMeta(BlockPage)}

const slugsOf = (nav: HTMLElement) => within(nav).getAllByRole('link').map(a => new URL(a.getAttribute('href')!, 'http://x').searchParams.get('tab')!)

// opened without a tab the page lands on Extrinsics, and Transfers sums native and token rows
export const EveryTab: StoryObj = {
    ...detail(BUSY),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            const nav = canvas.getByRole('navigation', {name: 'Block contents'})
            const slugs = slugsOf(nav)
            expect(slugs).toEqual(['extrinsics', 'transfers', 'events', 'logs'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Extrinsics/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['9', '13', '88', '3'])
            expect(canvas.queryByRole('navigation', {name: 'Transfers'})).toBeNull()
        }
    ),
}

// the Transfers group opens on Native and counts Native and Tokens apart
export const EveryTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'transfers'}),
    play: all(
        async ({canvasElement}) => expectNamedNavs(canvasElement),
        async ({canvas}) => {
            expect(within(canvas.getByRole('navigation', {name: 'Block contents'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
            const nav = canvas.getByRole('navigation', {name: 'Transfers'})
            const slugs = slugsOf(nav)
            expect(slugs).toEqual(['transfers', 'tokens'])
            expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Native/)
            expect(slugs.map(slug => tabCount(nav, slug))).toEqual(['12', '1'])
        }
    ),
}

// opening Tokens keeps Transfers active in the block strip
export const TokensKeepsGroupActive: StoryObj = {
    ...detail(BUSY, {tab: 'tokens'}),
    play: async ({canvas}) => {
        expect(within(canvas.getByRole('navigation', {name: 'Block contents'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(within(canvas.getByRole('navigation', {name: 'Transfers'})).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Tokens/)
    },
}

// a block with native transfers alone still shows the Transfers secondary strip
export const NativeOnlyTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'transfers', tokenTransfers: []}),
    play: async ({canvas}) => {
        expect(tabCount(canvas.getByRole('navigation', {name: 'Block contents'}), 'transfers')).toBe('12')
        const sub = canvas.getByRole('navigation', {name: 'Transfers'})
        expect(slugsOf(sub)).toEqual(['transfers'])
        expect(tabCount(sub, 'transfers')).toBe('12')
    },
}

// a block with token transfers alone links Transfers straight to Tokens and shows its secondary strip
export const TokensOnlyTransfersTab: StoryObj = {
    ...detail(BUSY, {tab: 'tokens', transfers: []}),
    play: async ({canvas}) => {
        expect(tabCount(canvas.getByRole('navigation', {name: 'Block contents'}), 'tokens')).toBe('1')
        const sub = canvas.getByRole('navigation', {name: 'Transfers'})
        expect(slugsOf(sub)).toEqual(['tokens'])
        expect(tabCount(sub, 'tokens')).toBe('1')
    },
}

// a block with neither native nor token transfers omits Transfers and falls back to Extrinsics
export const NoTransfersTab: StoryObj = {
    ...detail(QUIET, {tab: 'transfers'}),
    play: async ({canvas}) => {
        const nav = canvas.getByRole('navigation', {name: 'Block contents'})
        expect(slugsOf(nav)).toEqual(['extrinsics', 'events', 'logs'])
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Extrinsics/)
        expect(canvas.queryByRole('navigation', {name: 'Transfers'})).toBeNull()
    },
}
