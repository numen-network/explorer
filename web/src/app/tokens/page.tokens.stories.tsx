import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {token, UINT256_MAX, units, WTMR} from '../../../../mock/fixtures/evm.js'
import {columnTexts, expectPagersFit} from '../../../.storybook/fit'
import {MOCK_TOKEN_LOGO, withNetworkConfig} from '../../../.storybook/networkConfig'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {list} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Tokens/ERC20', ...pageMeta(TokensPage)}

// the token each row links to, in table order
const linked = (root: HTMLElement) => [...root.querySelectorAll('tbody a[href^="/token/"]')].map(link => link.getAttribute('href'))
const params = (a: Element) => Object.fromEntries(new URL((a as HTMLAnchorElement).href).searchParams)

export const Empty: StoryObj = {
    ...list([]),
    play: async ({canvas}) => {
        await expect(canvas.getByText('No tokens seen yet.')).toBeVisible()
    },
}

export const One: StoryObj = {
    ...list([WTMR]),
    play: async ({canvasElement}) => {
        expect(linked(canvasElement)).toEqual([`/token/${WTMR.id}`])
        expect(columnTexts(canvasElement, 'Contract')).toEqual([`SC ${shortHash(WTMR.id)}`])
    },
}

export const Many: StoryObj = {
    ...list([WTMR, ...Array.from({length: 19}, (_, n) => token(n))], 87, 4),
    play: async ({canvas, canvasElement}) => {
        expect(linked(canvasElement)).toHaveLength(20)
        const pages = [...canvasElement.querySelectorAll('[data-slot=pagination] a[href]')]
        expect(pages.length).toBeGreaterThan(0)
        for (const a of pages) expect(params(a)).toMatchObject({tab: 'erc20'})
        expect(canvas.getByRole('link', {name: 'last page, page 5'})).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

export const MetadataMissing: StoryObj = {
    ...list([
        token(1, {name: null}),
        token(2, {symbol: null}),
        token(3, {decimals: null}),
        token(4, {totalSupply: null}),
        token(5, {deployTx: null}),
        token(6, {name: null, symbol: null, decimals: null, totalSupply: null, deployTx: null}),
    ]),
    play: async ({canvas}) => {
        const table = canvas.getByRole('table')
        const rows = [...table.querySelectorAll<HTMLElement>('tbody tr')]
        expect(columnTexts(table, 'Total supply')).toEqual(['21M PLRS', '21M', '21E NOVA', '—', '21M ORE', '—'])
        expect(within(rows[0]).getByText('Unknown')).toBeVisible()
        expect(within(rows[0]).getByText('PLRS')).toBeVisible()
        expect(within(rows[1]).getByText('Redshift Credit')).toBeVisible()
        expect(within(rows[1]).queryByText('RSC')).toBeNull()
        expect(within(rows[5]).getByText('Unknown')).toBeVisible()
        expect(rows[5].querySelectorAll('a[href^="/token/"] span')).toHaveLength(1)
    },
}

// supplies across uint256 ceilings, exact, truncated, dust, and zero under the 10,000-row list cap
export const ExtremeNumbers: StoryObj = {
    ...list(
        [
            token(0, {name: 'A token name long enough to push every other column of the row', symbol: 'LONGSYMBOLTOKEN', totalSupply: UINT256_MAX, decimals: 18, holderCount: 2_147_483_647, transferCount: 2_147_483_647}),
            token(1, {totalSupply: UINT256_MAX, decimals: 0}),
            token(2, {totalSupply: '1', decimals: 18}),
            token(3, {totalSupply: units(123_456_789.123456, 12)}),
            token(5),
            token(4, {totalSupply: '0', holderCount: 0, transferCount: 1}),
        ],
        1_234_567,
        42
    ),
    play: async ({canvas, canvasElement}) => {
        const table = canvas.getByRole('table')
        expect(columnTexts(table, 'Total supply')).toEqual([
            '≈115,792,089,237,316,195,423,570,985,008,687,907.85Y LONGSYMBOLTOKEN',
            '≈115,792,089,237,316,195,423,570,985,008,687,907,853,269,984,665,640,564.03Y PLRS',
            '≈0 RSC',
            '≈123.45M NOVA',
            '21M ORE',
            '0 CMT',
        ])
        expect([columnTexts(table, 'Holders'), columnTexts(table, 'Transfers')].map(column => [column[0], column[5]])).toEqual([
            ['2,147,483,647', '0'],
            ['2,147,483,647', '1'],
        ])
        expect(canvas.getByText('Latest 10,000')).toBeVisible()
        expectPagersFit(canvasElement)
    },
}

const DESC_LONG = 'Wrapped governance token bridged from the canonical reserve vault on Numen mainnet'
const DESC_SHORT = 'USD-pegged stablecoin backed by audited on-chain reserves'
const DESC_UNNAMED = 'Unlabeled ERC20 token carrying an off-chain registry description'
const PROFILE_DESC_ONLY = token(0)
const PROFILE_LOGO_ONLY = token(2)
const PROFILE_PLAIN = token(1)
const PROFILE_UNNAMED_DESC = token(3, {name: null, symbol: null})

export const WithProfiles: StoryObj = withNetworkConfig(
    {
        ...list([WTMR, PROFILE_DESC_ONLY, PROFILE_LOGO_ONLY, PROFILE_PLAIN, PROFILE_UNNAMED_DESC]),
        play: async ({canvas, userEvent}) => {
            const rows = canvas.getByRole('table').querySelectorAll('tbody tr')
            const logoDescCell = rows[0].children[0] as HTMLElement
            const descOnlyCell = rows[1].children[0] as HTMLElement
            const logoOnlyCell = rows[2].children[0] as HTMLElement
            const plainCell = rows[3].children[0] as HTMLElement
            const unnamedDescCell = rows[4].children[0] as HTMLElement

            expect(logoDescCell.querySelector('img')!.getBoundingClientRect().width).toBe(28)
            const longDesc = within(logoDescCell).getByText(DESC_LONG)
            await userEvent.hover(longDesc)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(DESC_LONG)
            await userEvent.unhover(longDesc)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

            expect(descOnlyCell.querySelector('img')).toBeNull()
            const shortDesc = within(descOnlyCell).getByText(DESC_SHORT)
            await userEvent.hover(shortDesc)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(DESC_SHORT)
            await userEvent.unhover(shortDesc)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

            const inlineLogo = logoOnlyCell.querySelector('img')!
            expect(inlineLogo).not.toBeNull()
            expect(inlineLogo.getBoundingClientRect().width).toBeLessThan(28)
            expect(logoOnlyCell.querySelector('p')).toBeNull()

            expect(plainCell.querySelector('img')).toBeNull()
            expect(plainCell.querySelector('p')).toBeNull()

            expect(unnamedDescCell.querySelector('img')).toBeNull()
            expect(within(unnamedDescCell).getByText('Unknown')).toBeVisible()
            expect(within(unnamedDescCell).getByText(DESC_UNNAMED)).toBeVisible()
            expect(unnamedDescCell.querySelectorAll('a[href^="/token/"] span')).toHaveLength(1)
        },
    },
    {
        tokens: {
            [WTMR.id]: {logo: MOCK_TOKEN_LOGO, description: DESC_LONG},
            [PROFILE_DESC_ONLY.id]: {description: DESC_SHORT},
            [PROFILE_LOGO_ONLY.id]: {logo: MOCK_TOKEN_LOGO},
            [PROFILE_UNNAMED_DESC.id]: {description: DESC_UNNAMED},
        },
    }
)
