import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {withEventViews} from '@/lib/args'
import type {EventRow} from '@/lib/gql'
import {CHAIN_PROPS} from '../../../mock/fixtures/blocks.js'
import {cardsFit, expectFits} from '../../.storybook/fit'
import {EventsTable} from './EventsTable'
import {Card} from './ui/card'
import {BLOCK_EVENTS, opening} from './EventsTable.stories.helpers'

const meta = {title: 'Pages/Block/Events'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const inBlock = (rows: EventRow[]): Story => ({
    render: () => (
        <Card size="flush">
            <EventsTable rows={withEventViews(rows)} view="block" chain={CHAIN_PROPS} />
        </Card>
    ),
})

export const OneRow: Story = {
    ...inBlock(BLOCK_EVENTS.slice(0, 1)),
    play: async context => {
        const table = context.canvas.getByRole('table')
        expect(within(table).getAllByRole('row')).toHaveLength(2)
        await expect(within(table).getByText(`${BLOCK_EVENTS[0].pallet}.${BLOCK_EVENTS[0].method}`)).toBeVisible()
        await cardsFit(context)
    },
}

export const RowExpandedNested: Story = {
    ...inBlock(BLOCK_EVENTS),
    play: async context => {
        await opening('System.ExtrinsicSuccess')!(context)
        const canvas = within(context.canvasElement)
        await expect(canvas.getByText('dispatchInfo')).toBeVisible()
        await expect(canvas.getByText('refTime')).toBeVisible()
        await cardsFit(context)
        expectFits(...context.canvasElement.querySelectorAll('.sticky > div'))
    },
}
