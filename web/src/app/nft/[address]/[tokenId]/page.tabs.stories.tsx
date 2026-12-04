import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {tabCount} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import NftItemPage from './page'
import {badgeLong, badges, nftItemPage} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Tabs', ...pageMeta(NftItemPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'NFT'}))

export const EveryTab: StoryObj = {
    ...nftItemPage(badges, badgeLong),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(['transfers', 'inventory'].map(slug => tabCount(canvasElement, slug))).toEqual(['28', '15'])
        expect(strip.getByRole('link', {name: 'Contract'})).toBeVisible()
    },
}

export const InventoryOpen: StoryObj = {
    ...nftItemPage(badges, badgeLong, {}, {tab: 'inventory'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Inventory/)
    },
}
