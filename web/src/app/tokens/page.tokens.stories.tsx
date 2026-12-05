import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, screen, waitFor, within} from 'storybook/test'
import wtmr from '@/assets/tokens/wtmr.svg'
import {shortHash} from '@/lib/format'
import {token, UINT256_MAX, units, WTMR} from '../../../../mock/fixtures/evm.js'
import {columnTexts} from '../../../.storybook/fit'
import {withNetworkConfig} from '../../../.storybook/networkConfig'
import {pageMeta} from '../../../.storybook/page'
import TokensPage from './page'
import {list} from './page.stories.helpers'

// pages get the chain's EVM id from the root layout, token logos are keyed by it
export default {title: 'Pages/Tokens/ERC20', ...pageMeta(TokensPage)}

// the token each row links to, in table order
const linked = (root: HTMLElement) => [...root.querySelectorAll('tbody a[href^="/token/"]')].map(link => link.getAttribute('href'))

export const Empty = list([])

export const One: StoryObj = {
    ...list([WTMR]),
    play: async ({canvasElement}) => {
        expect(linked(canvasElement)).toEqual([`/token/${WTMR.id}`])
        expect(columnTexts(canvasElement, 'Contract')).toEqual([`SC ${shortHash(WTMR.id)}`])
    },
}

export const Many: StoryObj = {...list([WTMR, ...Array.from({length: 19}, (_, n) => token(n))], 87, 4), play: async ({canvasElement}) => expect(linked(canvasElement)).toHaveLength(20)}

export const LogoKnownAndFallback = list([WTMR, token(0)])

export const MetadataMissing = list([
    token(1, {name: null}),
    token(2, {symbol: null}),
    token(3, {decimals: null}),
    token(4, {totalSupply: null}),
    token(5, {deployTx: null}),
    token(6, {name: null, symbol: null, decimals: null, totalSupply: null, deployTx: null}),
])

// supplies from the uint256 ceiling down to a single base unit, and counts at
// the int32 ceiling and at none
export const ExtremeNumbers: StoryObj = {
    ...list(
        [
            token(0, {name: 'A token name long enough to push every other column of the row', symbol: 'LONGSYMBOLTOKEN', totalSupply: UINT256_MAX, decimals: 18, holderCount: 2_147_483_647, transferCount: 2_147_483_647}),
            token(1, {totalSupply: UINT256_MAX, decimals: 0}),
            token(2, {totalSupply: '1', decimals: 18}),
            token(3, {totalSupply: units(123_456_789.123456, 12)}),
            token(4, {totalSupply: '0', holderCount: 0, transferCount: 1}),
        ],
        1_234_567,
        42
    ),
    play: async ({canvas}) => {
        const table = canvas.getByRole('table')
        expect(columnTexts(table, 'Total supply')).toEqual([
            '≈115,792,089,237,316,195,423,570,985,008,687,907.85Y LONGSYMBOLTOKEN',
            '≈115,792,089,237,316,195,423,570,985,008,687,907,853,269,984,665,640,564.03Y PLRS',
            '≈0 RSC',
            '≈123.45M NOVA',
            '0 CMT',
        ])
        expect([columnTexts(table, 'Holders'), columnTexts(table, 'Transfers')].map(column => [column[0], column[4]])).toEqual([
            ['2,147,483,647', '0'],
            ['2,147,483,647', '1'],
        ])
    },
}

// a supply that ends within two decimals reads as it is, a cut one carries ≈
// and a few billion of the smallest unit of an 18 decimal token is ≈0
export const SupplyShortForms: StoryObj = {
    ...list([token(5), token(0, {totalSupply: units(52_513_000, 6)}), token(9, {name: 'Numen DEX LP', symbol: 'NLP', decimals: 18, totalSupply: '3162277660'})]),
    play: async ({canvas}) => expect(columnTexts(canvas.getByRole('table'), 'Total supply')).toEqual(['21M ORE', '≈52.51M oUSD', '≈0 NLP']),
}

const DESC_LONG = 'Wrapped governance token bridged from the canonical reserve vault on Numen mainnet'
const DESC_SHORT = 'USD-pegged stablecoin backed by audited on-chain reserves'
const PROFILE_SHORT = token(0)
const PROFILE_PLAIN = token(1)

export const WithProfiles: StoryObj = withNetworkConfig(
    {
        ...list([WTMR, PROFILE_SHORT, PROFILE_PLAIN]),
        play: async ({canvas, userEvent}) => {
            const rows = canvas.getByRole('table').querySelectorAll('tbody tr')
            const longCell = rows[0].children[0] as HTMLElement
            const shortCell = rows[1].children[0] as HTMLElement
            const plainCell = rows[2].children[0] as HTMLElement

            expect(longCell.querySelector('img')!.getBoundingClientRect().width).toBe(28)
            const longDesc = within(longCell).getByText(DESC_LONG)
            await userEvent.hover(longDesc)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(DESC_LONG)
            await userEvent.unhover(longDesc)
            await waitFor(() => expect(screen.queryByRole('tooltip')).toBeNull())

            expect(shortCell.querySelector('img')).toBeNull()
            const shortDesc = within(shortCell).getByText(DESC_SHORT)
            await userEvent.hover(shortDesc)
            await expect(await screen.findByRole('tooltip')).toHaveTextContent(DESC_SHORT)
            await userEvent.unhover(shortDesc)

            expect(plainCell.querySelector('p')).toBeNull()
        },
    },
    {
        tokens: {
            [WTMR.id]: {logo: wtmr.src, description: DESC_LONG},
            [PROFILE_SHORT.id]: {description: DESC_SHORT},
        },
    }
)
