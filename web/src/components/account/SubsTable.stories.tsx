import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import {shortHash} from '@/lib/format'
import {CHAIN} from '../../../../mock/fixtures/accounts.js'
import {account, hashOf, subData} from '../../../../mock/fixtures.js'
import {columnTexts} from '../../../.storybook/fit'
import {type SubRow, SubsTable} from './SubsTable'

const meta = {title: 'Pages/Account/Identity | Sub'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (rows: SubRow[]) => (
    <Card size="flush">
        <SubsTable rows={rows} chain={CHAIN} />
    </Card>
)

export const Empty: Story = {
    render: () => table([]),
    play: async ({canvas}) => expect(canvas.getByText('None')).toBeVisible(),
}

// 32-byte raw name, hashed sub data, and Data None fallback
export const NameFormats: Story = {
    render: () =>
        table([
            {id: account(300), identitySubName: 'validator-payouts-europe-west-01', identitySubData: subData('validator-payouts-europe-west-01')},
            {id: account(301), identitySubName: null, identitySubData: {__kind: 'BlakeTwo256', value: hashOf('sub', 1)}},
            {id: account(302), identitySubName: null, identitySubData: {__kind: 'None'}},
        ]),
    play: async ({canvasElement}) => {
        expect(columnTexts(canvasElement, 'Sub identity')).toEqual([
            'validator-payouts-europe-west-01',
            `BlakeTwo256 ${shortHash(hashOf('sub', 1))}`,
            '—',
        ])
    },
}
