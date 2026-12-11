import type {StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {runtimePrecompiles} from '@/lib/runtime'
import {PEOPLE, chainInfo} from '../../../../mock/fixtures.js'
import {expectFits, expectPagersFit} from '../../../.storybook/fit'
import {pageMeta, pageStory} from '../../../.storybook/page'
import {sourcifyByAddress, sourcifyContracts} from '../../../.storybook/sourcify'
import SearchPage from './page'
import {NOVA, hits, results} from './page.stories.helpers'

export default {title: 'Pages/Search/Contracts', ...pageMeta(SearchPage)}

const VERIFIED_ADDR = '0x059e1b38e1d3e7daa5630a3c9aa2a81aab006423'
const PRECOMPILE_WRAPPER = '0x059e1b38e1d3e7daa5630a3c9aa2a81aab006424'

export const VerifiedAndWellKnown: StoryObj = {
    ...pageStory(hits([], []), {
        searchParams: {q: 'hyperlane', tab: 'contracts'},
        msw: [
            sourcifyContracts([{address: VERIFIED_ADDR, match: 'exact_match', matchId: '1'}]),
            sourcifyByAddress({
                [VERIFIED_ADDR]: {
                    body: {
                        compilation: {
                            name: 'HyperlaneCustomRouter',
                            fullyQualifiedName: 'contracts/HyperlaneCustomRouter.sol:HyperlaneCustomRouter',
                        },
                    },
                },
            }),
        ],
    }),
    play: async ({canvas, canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/address/"]')]
        const texts = rows.map(r => r.textContent ?? '')
        expect(texts.some(t => t.includes('Hyperlane Bridge'))).toBe(true)
        expect(texts.some(t => t.includes('HyperlaneCustomRouter'))).toBe(true)
        expect(canvas.getByLabelText('Verified')).toBeVisible()
        expect(rows.length).toBeGreaterThanOrEqual(8)
        expectFits(...rows)
    },
}

export const Precompiles: StoryObj = {
    ...pageStory(hits([], []), {
        searchParams: {q: 'precompile', tab: 'contracts'},
        msw: [
            sourcifyContracts([{address: PRECOMPILE_WRAPPER, match: 'exact_match', matchId: '1'}]),
            sourcifyByAddress({
                [PRECOMPILE_WRAPPER]: {
                    body: {
                        compilation: {
                            name: 'PrecompileWrapper',
                            fullyQualifiedName: 'contracts/PrecompileWrapper.sol:PrecompileWrapper',
                        },
                    },
                },
            }),
        ],
    }),
    play: async ({canvas, canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/address/"]')]
        const nativeRow = rows.find(r => r.getAttribute('href') === `/address/${chainInfo.nativeErc20}`)
        expect(nativeRow).toBeDefined()
        expect(nativeRow!.textContent).toContain(`${chainInfo.symbol} (native)`)
        expect(rows.filter(r => r.querySelector('[data-slot=badge]')?.textContent === 'Precompile')).toHaveLength(1 + Object.keys(runtimePrecompiles()).length)
        expect(canvas.getByLabelText('Verified')).toBeVisible()
        expectFits(...rows)
    },
}

export const Empty: StoryObj = {
    ...results('nova', [PEOPLE[5]], [NOVA], {tab: 'contracts'}),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

const VAULT_CONTRACTS = Array.from({length: 25}, (_, i) => ({
    address: `0x${(0xd001 + i).toString(16).padStart(40, '0')}`,
    name: `Vault${String(i + 1).padStart(2, '0')}`,
    matchId: String(i + 1),
}))

export const PageTwo: StoryObj = {
    ...pageStory(hits([], []), {
        searchParams: {q: 'vault', tab: 'contracts', page: '2'},
        msw: [
            sourcifyContracts(VAULT_CONTRACTS.map(({address, matchId}) => ({address, match: 'exact_match', matchId}))),
            sourcifyByAddress(
                Object.fromEntries(
                    VAULT_CONTRACTS.map(({address, name}) => [
                        address,
                        {body: {compilation: {name, fullyQualifiedName: `contracts/${name}.sol:${name}`}}},
                    ])
                )
            ),
        ],
    }),
    play: async ({canvas, canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll<HTMLElement>('a[href^="/address/"]')]
        expect(rows.map(r => r.getAttribute('href'))).toEqual(VAULT_CONTRACTS.slice(20).map(c => `/address/${c.address}`))
        expect(canvas.getAllByLabelText('Verified')).toHaveLength(5)
        expect(canvasElement.querySelector('nav[aria-label="Search"] a[href*="tab=contracts"] [data-slot=badge]')!.textContent).toBe('25')
        expect(canvas.getByRole('link', {name: 'last page, page 2'})).toBeVisible()
        expectPagersFit(canvasElement)
        expectFits(...rows)
    },
}
