import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, waitFor, within} from 'storybook/test'
import type {AbiFunction} from 'viem'
import {extractReadFunctions} from '@/lib/evmRead'
import {SOURCIFY_VERIFY_GUIDE} from '@/lib/sourcify'
import {bytecode, evmAddress, evmTx, exit, EXIT, WTMR} from '../../../../../mock/fixtures/evm.js'
import {NOT_VERIFIED, NST} from '../../../../../mock/fixtures/sourcify.js'
import {expectFits, tabPanel} from '../../../../.storybook/fit'
import {pageMeta} from '../../../../.storybook/page'
import {encodeReturn, ethCall} from '../../../../.storybook/rpc'
import {sourcify, sourcifyByAddress} from '../../../../.storybook/sourcify'
import TokenPage from './page'
import {tokenPage} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Token/Contract', ...pageMeta(TokenPage)}

const wtmrDeploy = evmTx(WTMR.deployTx.block.height, 0, {from: evmAddress(0), to: null, contractAddress: WTMR.id, input: bytecode(3_072), gasLimit: '3000000', gasUsed: '2100000', ...exit(EXIT.returned)})
const NAME_FN = extractReadFunctions(NST.abi).find(f => f.name === 'name')!
const IMPL_ADDR = evmAddress(99).toLowerCase()

// the token's own contract, read from Sourcify
export const Verified: StoryObj = {
    ...tokenPage(WTMR, {created: [wtmrDeploy], msw: [sourcify({body: NST})]}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        const nav = within(canvasElement).getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeVisible()
        const panel = tabPanel(canvasElement, 'Token')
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

// plain unverified token shows status and guide link with no sub-tab strip or verified mark
export const Unverified: StoryObj = {
    ...tokenPage(WTMR, {created: [wtmrDeploy]}, {tab: 'contract'}),
    play: async ({canvasElement}) => {
        const nav = within(canvasElement).getByRole('navigation', {name: 'Token'})
        const contractTab = within(nav).getByRole('link', {name: 'Contract'})
        expect(contractTab).toHaveAttribute('aria-current', 'page')
        expect(contractTab.querySelector('[data-slot=verified]')).toBeNull()
        const panel = tabPanel(canvasElement, 'Token')
        expect(within(panel).getByText('Not verified')).toBeVisible()
        expect(within(panel).getByRole('link', {name: /How to verify/})).toHaveAttribute('href', SOURCIFY_VERIFY_GUIDE)
        expect(within(panel).getByText('Creation code', {selector: 'div'}).nextElementSibling).toHaveTextContent('3,072 bytes')
        expect(within(panel).queryByRole('tablist')).toBeNull()
        expect(within(panel).queryAllByRole('tab')).toEqual([])
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

export const ReadContract: StoryObj = {
    ...tokenPage(
        WTMR,
        {
            created: [wtmrDeploy],
            msw: [sourcify({body: NST}), ethCall({[NAME_FN.selector]: encodeReturn(NAME_FN.item as AbiFunction, 'Wrapped Numen')})],
        },
        {tab: 'contract', view: 'read'}
    ),
    play: async ({canvasElement, userEvent}) => {
        const panel = tabPanel(canvasElement, 'Token')
        expect(within(panel).getByRole('tab', {name: 'Read Contract'})).toHaveAttribute('aria-selected', 'true')
        const nameCard = panel.querySelector<HTMLElement>(`#read-read-${NAME_FN.selector}`)!
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        await waitFor(() => expect(within(nameCard).getByText('Wrapped Numen')).toBeVisible())
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}

// proxy itself is unverified on Sourcify, but DB proxy detection surfaces its verified implementation
const proxyTargets: string[] = []

export const ReadAsProxyUnverifiedProxy: StoryObj = {
    ...tokenPage(
        {...WTMR, implementations: [IMPL_ADDR]},
        {
            created: [wtmrDeploy],
            msw: [
                sourcifyByAddress({
                    [WTMR.id]: {status: 404, body: NOT_VERIFIED},
                    [IMPL_ADDR]: {body: NST},
                }),
                ethCall(req => {
                    proxyTargets.push(req.to)
                    return encodeReturn(NAME_FN.item as AbiFunction, 'Proxied Token')
                }),
            ],
        },
        {tab: 'contract', view: 'proxyread'}
    ),
    play: async ({canvasElement, userEvent}) => {
        proxyTargets.length = 0
        const nav = within(canvasElement).getByRole('navigation', {name: 'Token'})
        expect(within(nav).getByRole('link', {name: 'Contract'}).querySelector('[data-slot=verified]')).toBeNull()
        const panel = tabPanel(canvasElement, 'Token')
        expect(within(panel).queryByRole('tab', {name: 'Read Contract'})).toBeNull()
        expect(within(panel).getByRole('tab', {name: 'Read as proxy'})).toHaveAttribute('aria-selected', 'true')
        const nameCard = panel.querySelector<HTMLElement>(`#read-proxyread-${NAME_FN.selector}`)!
        await userEvent.click(within(nameCard).getByRole('button', {name: /4\.\s*name/}))
        await waitFor(() => expect(within(nameCard).getByText('Proxied Token')).toBeVisible())
        expect(proxyTargets).toEqual([WTMR.id.toLowerCase()])
        expectFits(...panel.querySelectorAll('[data-slot=card]'))
    },
}
