import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import type {AbiFunction} from 'viem'
import {extractReadFunctions} from '@/lib/evmRead'
import {bytecode, evmAddress, evmTx, exit, EXIT, proxy} from '../../../../../../mock/fixtures/evm.js'
import {NOT_VERIFIED, NST} from '../../../../../../mock/fixtures/sourcify.js'
import {expectFits, tabPanel} from '../../../../../.storybook/fit'
import {pageMeta} from '../../../../../.storybook/page'
import {encodeReturn, ethCall} from '../../../../../.storybook/rpc'
import {sourcify, sourcifyByAddress} from '../../../../../.storybook/sourcify'
import NftItemPage from './page'
import {nftItemPage, stone42, stones} from './page.stories.helpers'

export default {title: 'Pages/NFT Item/Contract', ...pageMeta(NftItemPage)}

const stonesDeploy = evmTx(stones.deployTx!.block.height, 0, {
    from: evmAddress(0),
    to: null,
    contractAddress: stones.id,
    input: bytecode(3_072),
    gasLimit: '3000000',
    gasUsed: '2100000',
    ...exit(EXIT.returned),
})
const NAME_FN = extractReadFunctions(NST.abi).find(f => f.name === 'name')!
const IMPL_ADDR = evmAddress(99).toLowerCase()

export const Verified: StoryObj = {
    ...nftItemPage(stones, stone42, {created: [stonesDeploy], msw: [sourcify({body: NST})]}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        const nav = within(canvasElement).getByRole('navigation', {name: 'NFT'})
        expect(within(nav).getByRole('link', {current: 'page'})).toHaveAccessibleName(/^Contract$/)
        expect(within(nav).getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeVisible()
        const panel = tabPanel(canvasElement, 'NFT')
        expect(within(panel).getByText('Exact match')).toBeVisible()
        expect(within(panel).getByText('License', {selector: 'div'}).nextElementSibling).toHaveTextContent('MIT')
        expect(within(panel).getByText('Creation code', {selector: 'div'}).nextElementSibling).toHaveTextContent('3,072 bytes')
        expect(within(panel).getByRole('heading', {name: 'Contract Code'})).toBeVisible()
        expect(within(panel).getByText('Constructor Arguments')).toBeVisible()
        expect(within(panel).getByText('Decoded View')).toBeVisible()
        expect(within(panel).getByText('1000000000000000000000000')).toBeVisible()
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

export const Unverified: StoryObj = {
    ...nftItemPage(stones, stone42, {created: [stonesDeploy], msw: [sourcify({status: 404, body: NOT_VERIFIED})]}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        const nav = within(canvasElement).getByRole('navigation', {name: 'NFT'})
        expect(within(nav).getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeNull()
        const panel = tabPanel(canvasElement, 'NFT')
        expect(within(panel).getByText('Not verified')).toBeVisible()
        expect(within(panel).getByRole('link', {name: /How to verify/})).toBeVisible()
        expect(within(panel).getByText('Creation code', {selector: 'div'}).nextElementSibling).toHaveTextContent('3,072 bytes')
        expect(within(panel).queryByRole('tab', {name: 'Read Contract'})).toBeNull()
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

export const ReadContract: StoryObj = {
    ...nftItemPage(
        stones,
        stone42,
        {
            created: [stonesDeploy],
            msw: [
                sourcify({body: NST}),
                ethCall(req => (req.selector === NAME_FN.selector ? encodeReturn(NAME_FN.item as AbiFunction, 'Numen Genesis Stones') : {result: '0x'})),
            ],
        },
        {tab: 'contract', view: 'read'}
    ),
    play: async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'NFT')
        expect(within(panel).getByRole('tab', {name: 'Read Contract'})).toHaveAttribute('aria-selected', 'true')
        const nameCard = panel.querySelector<HTMLElement>(`#read-read-${NAME_FN.selector}`)!
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        await waitFor(() => expect(within(nameCard).getByText('Numen Genesis Stones')).toBeVisible())
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

const proxyTargets: string[] = []

export const ReadAsProxy: StoryObj = {
    ...nftItemPage(
        {...stones, ...proxy('Eip1967Direct', IMPL_ADDR)},
        stone42,
        {
            created: [stonesDeploy],
            msw: [
                sourcifyByAddress({
                    [stones.id]: {status: 404, body: NOT_VERIFIED},
                    [IMPL_ADDR]: {body: NST},
                }),
                ethCall(req => {
                    if (req.selector !== NAME_FN.selector) return {result: '0x'}
                    proxyTargets.push(req.to)
                    return encodeReturn(NAME_FN.item as AbiFunction, 'Proxied Stones')
                }),
            ],
        },
        {tab: 'contract', view: 'proxyread'}
    ),
    beforeEach: () => {
        proxyTargets.length = 0
    },
    play: async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'NFT')
        expect(within(panel).queryByRole('tab', {name: 'Read Contract'})).toBeNull()
        expect(within(panel).getByRole('tab', {name: 'Read as proxy'})).toHaveAttribute('aria-selected', 'true')
        const nameCard = panel.querySelector<HTMLElement>(`#read-proxyread-${NAME_FN.selector}`)!
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        await waitFor(() => expect(within(nameCard).getByText('Proxied Stones')).toBeVisible())
        expect(proxyTargets).toEqual([stones.id.toLowerCase()])
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}
