import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {EvmLabelsProvider} from '@/components/wellKnown'
import {fmtBalance, shortHash} from '@/lib/format'
import type {TokenTransferRow} from '@/lib/gql'
import {HEAD} from '../../../mock/fixtures.js'
import {MAX_U128, SUBJECT_EVM, tokenTransferCases, tokenTransferPoisoning, tokenTransferSources} from '../../../mock/fixtures/accounts.js'
import {evmAddress, WTMR, ZERO_ADDRESS} from '../../../mock/fixtures/evm.js'
import {columnTexts, poisonedRows} from '../../.storybook/fit'
import {TokenTransfersTable} from './TokenTransfersTable'

// token icons are keyed by chain id, which only the provider knows
const meta = {title: 'Pages/Account/Transfers | ERC20'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const LABELED_CONTRACT = evmAddress(99)
const SOURCES = tokenTransferSources(HEAD - 10)
const SELF_MINT_AND_LABELS: TokenTransferRow[] = [
    {...SOURCES[0], from: SUBJECT_EVM, to: SUBJECT_EVM},
    {...SOURCES[1], from: ZERO_ADDRESS, to: SUBJECT_EVM},
    {...SOURCES[2], from: SUBJECT_EVM, to: WTMR.id},
    {...SOURCES[0], id: `${SOURCES[0].id}-contract`, from: LABELED_CONTRACT, to: SUBJECT_EVM},
]

const EVERY_SHAPE: TokenTransferRow[] = [...tokenTransferCases(HEAD - 3), ...SELF_MINT_AND_LABELS, ...tokenTransferPoisoning(HEAD - 20)]

// nameless/decimal-less tokens, u128 ceiling, self-transfer, mint, labeled token/contract addresses, tx/extrinsic/block sources, and poisoning marks
export const EveryShape: Story = {
    render: () => (
        <Card size="flush">
            <EvmLabelsProvider tokens={[WTMR]} contracts={[LABELED_CONTRACT]}>
                <TokenTransfersTable rows={EVERY_SHAPE} evm={SUBJECT_EVM} />
            </EvmLabelsProvider>
        </Card>
    ),
    play: async ({canvas, canvasElement}) => {
        const rows = [...canvasElement.querySelectorAll('tbody tr')]
        expect(rows).toHaveLength(EVERY_SHAPE.length)

        // symbol: null -> shortHash, decimals: null -> raw units, MAX_U128 formatted
        const tokens = columnTexts(canvasElement, 'Token')
        const amounts = columnTexts(canvasElement, 'Amount')
        expect(tokens[0]).toBe('0xe2e2…e2e2')
        expect(amounts[0]).toBe('42')
        expect(tokens[1]).toBe('LONGNAME')
        expect(amounts[1]).toBe(fmtBalance(MAX_U128, 18))

        // self-transfer, Zero Address mint, token label, and contract badge
        const froms = columnTexts(canvasElement, 'From')
        const tos = columnTexts(canvasElement, 'To')
        expect([froms[2], tos[2]]).toEqual(['self', 'self'])
        expect([froms[3], tos[3]]).toEqual(['Zero Address', 'self'])
        expect([froms[4], tos[4]]).toEqual(['self', WTMR.symbol])
        expect([froms[5], tos[5]]).toEqual([`SC ${shortHash(LABELED_CONTRACT)}`, 'self'])

        // tx link fallback chain: /tx, /extrinsic, /block
        const sourceKinds = rows.slice(2, 5).map(tr => tr.querySelector('td a')!.getAttribute('href')!.split('/')[1])
        expect(sourceKinds).toEqual(['tx', 'extrinsic', 'block'])

        // address poisoning rows
        expect(poisonedRows(rows)).toEqual([false, false, false, false, false, false, false, true, true, false, false])
        expect(canvas.getAllByRole('img', {name: 'Suspected address poisoning'})).toHaveLength(2)
    },
}
