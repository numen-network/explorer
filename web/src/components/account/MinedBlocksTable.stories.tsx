import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect} from 'storybook/test'
import {Card} from '@/components/ui/card'
import type {MinedBlockRow} from '@/lib/gql'
import {CHAIN} from '../../../../mock/fixtures/accounts.js'
import {MinedBlocksTable} from './MinedBlocksTable'

const meta = {title: 'Pages/Account/Mining'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const table = (rows: MinedBlockRow[]) => (
    <Card size="flush">
        <MinedBlocksTable rows={rows} chain={CHAIN} />
    </Card>
)

export const BlocksEmpty: Story = {
    render: () => table([]),
    play: async ({canvas}) => expect(canvas.getByText('No blocks yet.')).toBeVisible(),
}
