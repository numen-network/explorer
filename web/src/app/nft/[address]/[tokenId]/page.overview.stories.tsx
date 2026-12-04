import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import type {NftCollectionRow} from '@/lib/gql'
import {NFT_LONG_ID} from '../../../../../../mock/fixtures/evm.js'
import {all, cardsFit, expectFits, expectTimesFit} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import NftItemPage from './page'
import {badgeLong, badges, nftItemPage, stone42, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Overview', ...pageMeta(NftItemPage)}

const FIXED_DEPLOY_TS = '2026-09-20T08:35:06.000Z'

const card = (root: HTMLElement, title: 'Overview' | 'Basic Info') => within(root).getByText(title, {selector: 'div'}).closest<HTMLElement>('[data-slot=card]')!
const rowValue = (root: HTMLElement, title: 'Overview' | 'Basic Info', label: string) =>
    within(card(root, title)).getByText(label, {selector: 'div'}).nextElementSibling as HTMLElement

const deployedStones: NftCollectionRow = {...stones, deployTx: {...stones.deployTx!, timestamp: FIXED_DEPLOY_TS}}
const deployedBadges: NftCollectionRow = {...badges, deployTx: {...badges.deployTx!, timestamp: FIXED_DEPLOY_TS}}

export const Erc721Held: StoryObj = {
    ...nftItemPage(deployedStones, stone42),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const headingLink = within(canvas.getByRole('heading', {level: 1})).getByRole('link', {name: 'Numen Genesis Stones'})
        expect(headingLink).toHaveAttribute('href', `/nft/${stones.id}`)
        expect(rowValue(canvasElement, 'Overview', 'Token ID').textContent).toContain('42')
        expect(within(rowValue(canvasElement, 'Overview', 'Holder')).getByRole('link', {name: shortHash(stone42.owner!)})).toHaveAttribute('href', `/address/${stone42.owner}`)
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('1')
        expect(rowValue(canvasElement, 'Overview', 'Transfers').textContent).toBe('2')
        expect(within(card(canvasElement, 'Overview')).queryByText('Total Supply')).toBeNull()

        expect(within(rowValue(canvasElement, 'Basic Info', 'Contract')).getByRole('link', {name: shortHash(stones.id)})).toHaveAttribute('href', `/address/${stones.id}`)
        expect(rowValue(canvasElement, 'Basic Info', 'Issuing Time').textContent).toContain('2026-09-20 08:35:06 (UTC)')
        expectTimesFit(card(canvasElement, 'Basic Info'))
    }),
}

export const Erc721Burned: StoryObj = {
    ...nftItemPage(deployedStones, {...stone42, owner: null, holderCount: 0}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(rowValue(canvasElement, 'Overview', 'Holder').textContent).toBe('—')
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('0')
    }),
}

export const Erc1155WithSupply: StoryObj = {
    ...nftItemPage(deployedBadges, badgeLong),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const header = within(canvas.getByRole('heading', {level: 1}).parentElement!)
        await expect(header.getByText('ERC1155')).toBeVisible()
        expect(rowValue(canvasElement, 'Overview', 'Token ID').textContent).toContain(NFT_LONG_ID)
        expect(within(card(canvasElement, 'Overview')).queryByText('Holder')).toBeNull()
        expect(rowValue(canvasElement, 'Overview', 'Holders').textContent).toBe('15')
        expect(rowValue(canvasElement, 'Overview', 'Transfers').textContent).toBe('28')
        expect(rowValue(canvasElement, 'Overview', 'Total Supply').textContent).toBe('1,000')
        expectFits(card(canvasElement, 'Overview'), card(canvasElement, 'Basic Info'))
    }),
}

export const Erc1155NoSupply: StoryObj = {
    ...nftItemPage(deployedBadges, {...badgeLong, totalSupply: null}),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(within(card(canvasElement, 'Overview')).queryByText('Total Supply')).toBeNull()
    }),
}
