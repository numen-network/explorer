import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {shortHash} from '@/lib/format'
import {EVERY_HOLDING, evmAddress, holding, NUMN, pair, token, units, WTMR} from '../../../mock/fixtures/evm.js'
import {cardsFit, columnTexts, expectFits} from '../../.storybook/fit'
import {Card} from './ui/card'
import HoldingsTable from './HoldingsTable'

const meta = {
    title: 'Pages/Account/Tokens',
    component: HoldingsTable,
    decorators: [Story => <Card size="flush">{Story()}</Card>],
} satisfies Meta<typeof HoldingsTable>
export default meta
type Story = StoryObj<typeof meta>

const WTMR_HOLDING = holding(WTMR, units(1_234.5, 1), {id: 'plain', transferInVolume: units(1_300, 1), transferOutVolume: units(65.5, 1), transferInCount: 14, transferOutCount: 3})
const TEST = {address: token(2).id, symbol: 'TEST', decimals: 18}
const NAMELESS_A = evmAddress(201)
const NAMELESS_B = evmAddress(202)
const LONG_SYMBOL = token(17, {name: 'Long Spam Token', symbol: 'SUPERLONGSPAMTOKENSYMBOL2026EDITION', decimals: 18})
const LONG_SYMBOL_HOLDING = holding(LONG_SYMBOL, units(1_234.5678, 18), {
    id: 'long-symbol',
    transferInVolume: units(9_999.999, 18),
    transferOutVolume: units(1_234_567.89, 18),
    transferInCount: 42,
    transferOutCount: 9,
})

const EXPANDED_ROWS = [
    WTMR_HOLDING,
    holding(pair(10, NUMN, TEST), units(3.5, 18), {id: 'pool-standard'}),
    holding(pair(11, NUMN, {address: WTMR.id, symbol: 'wWTMR', decimals: WTMR.decimals}, {totalSupply: '3162277660', reserve0: units(1, 18), reserve1: '10'}), '3162276660', {id: 'pool-few-decimals'}),
    holding(
        pair(12, NUMN, TEST, {
            token0: NAMELESS_A,
            token1: NAMELESS_B,
            token0Symbol: null,
            token1Symbol: null,
            token0Decimals: null,
            token1Decimals: null,
            totalSupply: '100',
            reserve0: '500',
            reserve1: '1234',
        }),
        '25',
        {id: 'pool-nameless'}
    ),
    holding(pair(13, NUMN, TEST, {reserve0: null, reserve1: null}), units(3.5, 18), {id: 'pool-never-synced'}),
    holding(pair(14, NUMN, TEST, {reserve1: null}), units(3.5, 18), {id: 'pool-asymmetric'}),
    holding(pair(15, NUMN, TEST, {totalSupply: null}), units(3.5, 18), {id: 'pool-null-supply'}),
    holding(pair(16, NUMN, TEST, {totalSupply: '0'}), units(3.5, 18), {id: 'pool-zero-supply'}),
    LONG_SYMBOL_HOLDING,
]

export const Empty: Story = {
    args: {rows: []},
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

// a long name, a balance at the uint256 ceiling, no total supply, no decimals, an LP pair badge beside plain tokens, no symbol, no name and no transfer in
export const EveryCase: Story = {
    args: {rows: EVERY_HOLDING},
    play: async ctx => {
        const {canvas, canvasElement} = ctx
        await cardsFit(ctx)
        expect(canvas.getAllByRole('row')).toHaveLength(EVERY_HOLDING.length + 1)
        expect(canvas.getAllByText(/^LP /).map(badge => badge.textContent)).toEqual(['LP NUMN/wWTMR'])
        expect(columnTexts(canvasElement, 'Balance')[3]).toBe('77,000,000,000,000 NOVA')
        expect(columnTexts(canvasElement, /^Percentage/)[2]).toBe('—')
        expect(columnTexts(canvasElement, 'First Transfer-in')[9]).toBe('—')
        expect(within(canvas.getAllByRole('row')[10]).getAllByRole('link', {name: shortHash(EVERY_HOLDING[9].token.id)})[0]).toBeVisible()
    },
}

// expanded detail panels covering transfer tallies and every LP underlying calculation or omission branch
export const ExpandedDetails: Story = {
    args: {rows: EXPANDED_ROWS},
    play: async ctx => {
        const {canvas, canvasElement, userEvent} = ctx
        for (const button of canvas.getAllByRole('button', {name: 'expand'})) {
            button.scrollIntoView({block: 'nearest', inline: 'nearest'})
            await userEvent.click(button)
        }
        await cardsFit(ctx)
        const bodyRows = [...canvasElement.querySelectorAll<HTMLElement>('tbody tr')]
        expect(bodyRows).toHaveLength(EXPANDED_ROWS.length * 2)
        expectFits(...bodyRows.filter((_, i) => i % 2 === 1).map(r => r.querySelector<HTMLElement>('.sticky > div')!))
        const stat = (i: number, label: string) => within(bodyRows[i * 2 + 1]).queryByText(label)?.nextElementSibling?.textContent

        // plain token tally without Underlying
        expect(stat(0, 'Underlying NUMN')).toBeUndefined()
        expect(stat(0, 'Transfer-in Count')).toBe('14')
        expect(stat(0, 'Transfer-in Volume')).toBe('1,300 wWTMR')
        expect(stat(0, 'Transfer-out Count')).toBe('3')
        expect(stat(0, 'Transfer-out Volume')).toBe('65.5 wWTMR')

        // standard LP underlying
        expect(stat(1, 'Underlying NUMN')).toBe('≈2.2 NUMN')
        expect(stat(1, 'Underlying TEST')).toBe('≈5,517.99 TEST')

        // few-decimal member and 1000-share locked floor
        expect(stat(2, 'Underlying NUMN')).toBe('≈0.99 NUMN')
        expect(stat(2, 'Underlying wWTMR')).toBe('0.9 wWTMR')

        // nameless and decimal-less LP members fall back to shortHash and 0 decimals
        expect(stat(3, `Underlying ${shortHash(NAMELESS_A)}`)).toBe('125')
        expect(stat(3, `Underlying ${shortHash(NAMELESS_B)}`)).toBe('308')

        // never synced, asymmetric null reserve, null supply, and zero supply omit Underlying
        for (const i of [4, 5, 6, 7]) {
            expect(stat(i, 'Underlying NUMN')).toBeUndefined()
            expect(stat(i, 'Transfer-in Count')).toBe('1')
        }

        // long unbroken symbol wraps inside the expanded detail panel
        expect(stat(8, 'Transfer-in Volume')).toBe('≈9,999.99 SUPERLONGSPAMTOKENSYMBOL2026EDITION')
        expect(stat(8, 'Transfer-out Volume')).toBe('≈1.23M SUPERLONGSPAMTOKENSYMBOL2026EDITION')
    },
}
