import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {TreasuryPayoutRow} from '@/lib/gql'
import {numn} from '../../../../mock/fixtures.js'
import {CHAIN, EVERY_PAYOUT, payouts} from '../../../../mock/fixtures/accounts.js'
import {all, cardsFit, columnTexts} from '../../../.storybook/fit'
import {TreasuryTable} from './TreasuryTable'

const meta = {title: 'Pages/Account/Governance | Treasury'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (rows: TreasuryPayoutRow[], filtered?: boolean) => (
    <Card size="flush">
        <TreasuryTable rows={rows} chain={CHAIN} filtered={filtered} />
    </Card>
)

export const Empty: Story = {
    render: () => table([]),
    play: all(cardsFit, async ({canvasElement}) => expect(canvasElement.querySelector('tbody td')!.textContent).toBe('No payments yet.')),
}

export const FilteredEmpty: Story = {
    render: () => table([], true),
    play: all(cardsFit, async ({canvasElement}) => expect(canvasElement.querySelector('tbody td')!.textContent).toBe('No matching payments.')),
}

export const One: Story = {
    render: () => table(payouts(1)),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Source')).toEqual(['Spend #1'])
        expect(columnTexts(canvasElement, 'Role')).toEqual(['Beneficiary'])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual(['#1'])
        expect(columnTexts(canvasElement, 'Amount')).toEqual(['100 NUMN'])
        expect(columnTexts(canvasElement, 'Block')).toEqual(['#999,000'])
    }),
}

// every source and role, nullable descriptions and referenda (including bounty.referendum === null),
// bounty/child-bounty links vs plain spend text, and full-precision decimal amounts
const EVERY_ROW: TreasuryPayoutRow[] = (EVERY_PAYOUT as TreasuryPayoutRow[]).map((row, i) =>
    i === 0
        ? {...row, amount: numn(4_321.123456)}
        : i === 5
          ? {...row, bounty: {...row.bounty!, referendum: null}}
          : i === 6
            ? {...row, amount: numn(0.000001)}
            : row
)

export const EverySourceAndRole: Story = {
    render: () => table(EVERY_ROW),
    play: all(cardsFit, async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Source')).toEqual([
            'Spend #4',
            'Child bounty #3-1 · Audit report review',
            'Bounty #3 · Wallet audit',
            'Bounty #3 · Wallet audit',
            'Child bounty #3-2',
            'Bounty #2',
            'Spend #1',
        ])
        const sourceHrefs = within(canvasElement)
            .getAllByRole('row')
            .slice(1)
            .map(tr => tr.children[0].querySelector('a')?.getAttribute('href') ?? null)
        expect(sourceHrefs).toEqual([null, '/bounty/3', '/bounty/3', '/bounty/3', '/bounty/3', '/bounty/2', null])
        expect(columnTexts(canvasElement, 'Role')).toEqual(['Beneficiary', 'Beneficiary', 'Beneficiary', 'Curator', 'Curator', 'Beneficiary', 'Beneficiary'])
        expect(columnTexts(canvasElement, 'Referendum')).toEqual(['#28', '—', '#12', '#12', '—', '—', '—'])
        expect(columnTexts(canvasElement, 'Amount')).toEqual(['4,321.123456 NUMN', '500 NUMN', '4,500 NUMN', '380 NUMN', '25 NUMN', '1,200 NUMN', '0.000001 NUMN'])
    }),
}
