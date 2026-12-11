import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {shortAddr} from '@/components/AddressText'
import {Card} from '@/components/ui/card'
import type {SignatoryRow} from '@/lib/gql'
import {ss58Encode} from '@/lib/ss58'
import {CHAIN} from '../../../../mock/fixtures/accounts.js'
import {account, PEOPLE} from '../../../../mock/fixtures.js'
import {columnTexts} from '../../../.storybook/fit'
import {SignatoryTable} from './SignatoryTable'

const meta = {title: 'Pages/Account/Multisig | As a multisig address'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (rows: SignatoryRow[]) => (
    <Card size="flush">
        <SignatoryTable rows={rows} chain={CHAIN} />
    </Card>
)

// the last signatory never acted on chain, so it has no account row to name it
export const SignatoriesMany: Story = {
    render: () => table([...PEOPLE.slice(0, 4).map((p, i) => ({account: p, approved: 40 - i * 9, opened: 4 - i})), {account: {id: account(99), identityDisplay: null}, approved: 0, opened: 0}]),
    play: ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Signatory')).toEqual([
            'Polaris Guild',
            'Orbit Labs',
            shortAddr(ss58Encode(PEOPLE[2].id, CHAIN.ss58)),
            'Redshift',
            shortAddr(ss58Encode(account(99), CHAIN.ss58)),
        ])
        expect(columnTexts(canvasElement, 'Approved')).toEqual(['40', '31', '22', '13', '0'])
        expect(columnTexts(canvasElement, 'Opened')).toEqual(['4', '3', '2', '1', '0'])
    },
}
