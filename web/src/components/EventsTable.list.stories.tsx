import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {withEventViews} from '@/lib/args'
import type {EventRow} from '@/lib/gql'
import {CHAIN_PROPS} from '../../../mock/fixtures/blocks.js'
import {cardsFit, columnTexts} from '../../.storybook/fit'
import {EventsTable} from './EventsTable'
import {Card} from './ui/card'
import {BLOCK_EVENTS, opening} from './EventsTable.stories.helpers'

const meta = {title: 'Pages/Events/List'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const inList = (rows: EventRow[]): Story => ({
    render: () => (
        <Card size="flush">
            <EventsTable rows={withEventViews(rows)} view="list" chain={CHAIN_PROPS} />
        </Card>
    ),
})

// runtime events stand without an extrinsic, a batch item names the call that raised it, and clicking a row expands its args
export const SessionBatchAndExpanded: Story = {
    ...inList(BLOCK_EVENTS),
    play: async context => {
        const {canvas, canvasElement} = context
        await expect(canvas.getAllByText('from Balances.transfer_keep_alive').length).toBeGreaterThan(0)
        await expect(canvas.getAllByText('Initialization')).toHaveLength(3)
        await expect(canvas.getAllByText('Finalization')).toHaveLength(2)
        const phases = columnTexts(canvasElement, 'Phase')
        const extrinsics = columnTexts(canvasElement, 'Extrinsic')
        expect(extrinsics.filter((_, i) => phases[i] === 'Initialization' || phases[i] === 'Finalization')).toEqual(['—', '—', '—', '—', '—'])
        await opening('System.ExtrinsicSuccess')!(context)
        await expect(within(canvasElement).getByText('dispatchInfo')).toBeVisible()
        await cardsFit(context)
    },
}
