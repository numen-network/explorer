import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, within} from 'storybook/test'
import {mined, pick, proxied, timestampSet, transfer} from '../../../../../mock/fixtures/blocks.js'
import {all, cardsFit, expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {H, of, detail, payout} from './page.stories.helpers'

export default {title: 'Pages/Extrinsic/Events', ...pageMeta(ExtrinsicPage)}

export const One: StoryObj = {
    ...detail(pick(mined(H, [timestampSet]), 0), {tab: 'events'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Extrinsic')).getByRole('table')
        expect(table.querySelector('thead')).toBeNull()
        const rows = within(table).getAllByRole('row')
        expect(rows).toHaveLength(1)
        expect(rows[0].children[1].textContent).toBe('System.ExtrinsicSuccess')
        expectPagersFit(canvasElement)
    }),
}

export const Transfer: StoryObj = {
    ...detail(of(transfer), {tab: 'events'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Extrinsic')).getByRole('table')
        expect(table.querySelector('thead')).toBeNull()
        expect(within(table).getAllByRole('row')).toHaveLength(7)
        expect(within(table).queryByText(/^from /)).toBeNull()
        expectPagersFit(canvasElement)
    }),
}

export const ProxyNested: StoryObj = {
    ...detail(of(proxied), {tab: 'events'}),
    play: all(cardsFit, async ({canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Extrinsic')).getByRole('table')
        expect(table.querySelector('thead')).toBeNull()
        expect(within(table).getAllByRole('row')).toHaveLength(14)
        await expect(within(table).getAllByText('from Balances.transfer_keep_alive')).toHaveLength(3)
        await expect(within(table).getAllByText('from Utility.batch_all')).toHaveLength(4)
        await expect(within(table).getByText('from System.remark_with_event')).toBeVisible()
        expect(within(table).queryByText('from Proxy.proxy')).toBeNull()
        expect(within(table).getByText('Proxy.ProxyExecuted').textContent).toBe('Proxy.ProxyExecuted')
        expect(within(table).getByText('System.ExtrinsicSuccess').textContent).toBe('System.ExtrinsicSuccess')
        expectPagersFit(canvasElement)
    }),
}

export const PayoutBatch: StoryObj = {
    ...detail(payout, {tab: 'events'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Extrinsic')).getByRole('table')
        expect(within(table).getAllByRole('row')).toHaveLength(20)
        await expect(canvas.getByRole('link', {name: 'page 1', current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const PayoutBatchPage2: StoryObj = {
    ...detail(payout, {tab: 'events', page: '2'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Extrinsic')).getByRole('table')
        expect(within(table).getAllByRole('row')).toHaveLength(20)
        await expect(canvas.getByRole('link', {name: 'page 2', current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

const PAYOUT_LAST = lastPage(payout.events.length)

export const PayoutBatchLastPage: StoryObj = {
    ...detail(payout, {tab: 'events', page: PAYOUT_LAST}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const table = within(tabPanel(canvasElement, 'Extrinsic')).getByRole('table')
        expect(within(table).getAllByRole('row')).toHaveLength(payout.events.length - (Number(PAYOUT_LAST) - 1) * 20)
        await expect(canvas.getByRole('link', {name: `last page, page ${PAYOUT_LAST}`, current: 'page'})).toBeVisible()
        expectPagersFit(canvasElement)
    }),
}

export const EmptyPastLastPage: StoryObj = {
    ...detail(payout, {tab: 'events', page: '999'}),
    play: all(cardsFit, async ({canvas, canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Extrinsic')
        await expect(within(panel).getByText('None')).toBeVisible()
        await expect(canvas.getByRole('link', {name: `last page, page ${PAYOUT_LAST}`})).toBeVisible()
        expect(within(canvas.getByRole('navigation', {name: 'pagination'})).queryByRole('link', {current: 'page'})).toBeNull()
        expectPagersFit(canvasElement)
    }),
}
