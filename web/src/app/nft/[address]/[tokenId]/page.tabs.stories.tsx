import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {NST} from '../../../../../../mock/fixtures/sourcify.js'
import {tabCount} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import {sourcify} from '../../../../../.storybook/sourcify'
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
        expect(strip.getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeNull()
    },
}

export const InventoryOpen: StoryObj = {
    ...nftItemPage(badges, badgeLong, {}, {tab: 'inventory'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Inventory/)
    },
}

export const ContractOpen: StoryObj = {
    ...nftItemPage(badges, badgeLong, {msw: [sourcify({body: NST})]}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        const current = strip.getByRole('link', {current: 'page'})
        expect(current).toHaveAccessibleName(/^Contract$/)
        expect(current.querySelector('[data-slot=verified]')).toBeVisible()
    },
}

export const VerifiedContractTab: StoryObj = {
    ...nftItemPage(badges, badgeLong, {msw: [sourcify({body: NST})]}),
    play: async ({canvasElement}) => {
        const strip = nav(canvasElement)
        expect(strip.getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
        expect(strip.getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeVisible()
    },
}

export const UnknownTab: StoryObj = {
    ...nftItemPage(badges, badgeLong, {}, {tab: 'bogus'}),
    play: async ({canvasElement}) => {
        expect(nav(canvasElement).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Transfers/)
    },
}
