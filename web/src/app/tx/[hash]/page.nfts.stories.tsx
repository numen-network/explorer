import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortTokenId} from '@/lib/nft'
import {HEAD} from '../../../../../mock/fixtures.js'
import {evmAddress, evmTx, exit, EXIT, NFT_LONG_ID, nftCollection, nftTransfer, ZERO_ADDRESS} from '../../../../../mock/fixtures/evm.js'
import {expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import EvmTxPage from './page'
import {alice, bob, txPage} from './page.stories.helpers'

export default {title: 'Pages/EVM Transaction/NFT transfers', ...pageMeta(EvmTxPage)}

const stones = nftCollection(0, 'ERC721')
const badges = nftCollection(3, 'ERC1155')
const mintTx = evmTx(HEAD - 15, 0, {from: alice, to: stones.id, input: '0x40c10f19', gasLimit: '120000', gasUsed: '84200', ...exit(EXIT.returned)})

export const OneErc721: StoryObj = {
    ...txPage(mintTx, {nftTransfers: [nftTransfer(stones, '42', mintTx.block.height, 0, {from: ZERO_ADDRESS, to: bob})], nftCollections: [stones]}),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        await expect(scope.getByText('Zero Address')).toBeVisible()
        expect(scope.getByRole('link', {name: '#42'})).toHaveAttribute('href', `/nft/${stones.id}/42`)
        expect(scope.getByRole('link', {name: 'NGS'})).toHaveAttribute('href', `/nft/${stones.id}`)
        await expect(scope.getByText('ERC721')).toBeVisible()
        expect(scope.queryByText(/^×/)).toBeNull()
        expectPagersFit(canvasElement)
    },
}

export const MixedStandards: StoryObj = {
    ...txPage(
        mintTx,
        {
            nftTransfers: [
                nftTransfer(stones, '7', mintTx.block.height, 0, {from: alice, to: bob}),
                nftTransfer(badges, NFT_LONG_ID, mintTx.block.height, 1, {from: alice, to: evmAddress(9), amount: '25'}),
            ],
            nftCollections: [stones, badges],
        },
        {tab: 'nfts'}
    ),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Transaction')
        const scope = within(panel)
        expect(scope.getByRole('link', {name: `#${shortTokenId(NFT_LONG_ID)}`})).toHaveAttribute('href', `/nft/${badges.id}/${NFT_LONG_ID}`)
        await expect(scope.getByText('× 25')).toBeVisible()
        await expect(scope.getByText('ERC1155')).toBeVisible()
    },
}
