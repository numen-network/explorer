import type {Meta, StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {withEventViews} from '@/lib/args'
import type {EventRow} from '@/lib/gql'
import {HEAD} from '../../../mock/fixtures.js'
import {CHAIN_PROPS, mined, pick, proxied, timestampSet} from '../../../mock/fixtures/blocks.js'
import {cardsFit, expectFits} from '../../.storybook/fit'
import {EventsTable} from './EventsTable'
import {Card} from './ui/card'
import {opening} from './EventsTable.stories.helpers'

const meta = {title: 'Pages/Extrinsic/Events'} satisfies Meta
export default meta
type Story = StoryObj<typeof meta>

const PROXY_EVENTS = pick(mined(HEAD - 120, [timestampSet, proxied]), 1).events as EventRow[]

const inExtrinsic = (rows: EventRow[]): Story => ({
    render: () => (
        <Card size="flush">
            <EventsTable rows={withEventViews(rows)} view="extrinsic" parent={{pallet: 'Proxy', method: 'proxy'}} chain={CHAIN_PROPS} />
        </Card>
    ),
})

export const RowExpanded: Story = {
    ...inExtrinsic(PROXY_EVENTS),
    play: async context => {
        const canvas = within(context.canvasElement)
        const panelOf = (name: string) => canvas.getAllByText(name)[0].closest('tr')!.nextElementSibling as HTMLElement

        await opening('Proxy.ProxyExecuted')!(context)
        const proxyPanel = within(panelOf('Proxy.ProxyExecuted'))
        await expect(proxyPanel.getByText('result')).toBeVisible()
        await expect(proxyPanel.getByText('Ok')).toBeVisible()
        await expect(proxyPanel.getByRole('tab', {name: 'Table'})).toHaveAttribute('aria-selected', 'true')

        await opening('Utility.ItemCompleted')!(context)
        const emptyRow = panelOf('Utility.ItemCompleted')
        const emptyPanel = within(emptyRow)
        expect(emptyPanel.queryByRole('tab', {name: 'Table'})).toBeNull()
        expect(emptyRow.querySelector('pre')).toBeNull()
        await expect(emptyPanel.getByText('—')).toBeVisible()

        await opening('Balances.Transfer')!(context)
        const transferPanel = within(panelOf('Balances.Transfer'))
        await expect(transferPanel.getByText('from')).toBeVisible()
        await expect(transferPanel.getByText('amount')).toBeVisible()
        await expect(transferPanel.getByRole('tab', {name: 'Table'})).toHaveAttribute('aria-selected', 'true')
        await userEvent.click(transferPanel.getByRole('tab', {name: 'JSON'}))
        await expect(transferPanel.getByText(/"amount"/)).toBeVisible()
        await cardsFit(context)
        expectFits(...context.canvasElement.querySelectorAll('.sticky > div'))
        await userEvent.click(transferPanel.getByRole('tab', {name: 'Table'}))
        await expect(transferPanel.getByText('from')).toBeVisible()
        await expect(transferPanel.getByText('amount')).toBeVisible()
        await cardsFit(context)
        expectFits(...context.canvasElement.querySelectorAll('.sticky > div'))
    },
}

// a runtime newer than the metadata the explorer ships with leaves only the raw args
export const RowExpandedUnknownRuntime: Story = {
    ...inExtrinsic(PROXY_EVENTS.map(e => ({...e, block: {...e.block, specVersion: 999}}))),
    play: async context => {
        await opening('Balances.Transfer')!(context)
        const canvas = within(context.canvasElement)
        await expect(canvas.queryByRole('tab', {name: 'Table'})).toBeNull()
        await expect(canvas.getByText(/"amount"/)).toBeVisible()
        await cardsFit(context)
        expectFits(...context.canvasElement.querySelectorAll('.sticky > div'))
    },
}
