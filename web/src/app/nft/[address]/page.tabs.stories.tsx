import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {NST} from '../../../../../mock/fixtures/sourcify.js'
import {tabCount} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {sourcify} from '../../../../.storybook/sourcify'
import NftCollectionPage from './page'
import {nftCollectionPage, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Collection/Tabs', ...pageMeta(NftCollectionPage)}

const nav = (root: HTMLElement) => within(within(root).getByRole('navigation', {name: 'NFT Collection'}))

export const EveryTab: StoryObj = {
    ...nftCollectionPage(stones),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(['transfers', 'holders', 'inventory'].map(slug => tabCount(canvasElement, slug))).toEqual(['24,619', '1,842', '10,000'])
        expect(strip.getByRole('link', {name: 'Contract'})).toBeVisible()
        expect(strip.getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeNull()
    },
}

export const HoldersOpen: StoryObj = {
    ...nftCollectionPage(stones, {}, {tab: 'holders'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Holders/)
    },
}

export const InventoryOpen: StoryObj = {
    ...nftCollectionPage(stones, {}, {tab: 'inventory'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Inventory/)
    },
}

export const ContractOpen: StoryObj = {
    ...nftCollectionPage(stones, {msw: [sourcify({body: NST})]}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        const current = strip.getByRole('link', {current: 'page'})
        expect(current).toHaveAccessibleName(/^Contract$/)
        expect(current.querySelector('[data-slot=verified]')).toBeVisible()
    },
}

export const VerifiedContractTab: StoryObj = {
    ...nftCollectionPage(stones, {msw: [sourcify({body: NST})]}),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(strip.getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeVisible()
    },
}

export const UnknownTab: StoryObj = {
    ...nftCollectionPage(stones, {}, {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
    },
}
