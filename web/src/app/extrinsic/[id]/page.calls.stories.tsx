import type {StoryObj} from '@storybook/nextjs-vite'
import {expect, userEvent, within} from 'storybook/test'
import {batchAll, batchInterrupted, batchOfProxies, failedReferendumSubmission, failedVoteRemoval, heartbeat, proxied, referendumSubmission, transfer} from '../../../../../mock/fixtures/blocks.js'
import {expectPagersFit, tabPanel} from '../../../../.storybook/fit'
import {lastPage, pageMeta} from '../../../../.storybook/page'
import ExtrinsicPage from './page'
import {of, detail, expectCallRowsFit, payout} from './page.stories.helpers'

export default {title: 'Pages/Extrinsic/Calls', ...pageMeta(ExtrinsicPage)}

const calls = (picked: Parameters<typeof detail>[0], page = '1') => detail(picked, {tab: 'calls', page})

const expandAll: StoryObj['play'] = async ({canvasElement}) => {
    for (const trigger of within(canvasElement).getAllByRole('button', {expanded: false})) await userEvent.click(trigger)
}

// what the call rows show for their outcome, leaving out the extrinsic's own badge above the tabs
const outcomes = (root: HTMLElement) => [...root.querySelectorAll('[data-slot=collapsible-trigger] [data-slot=badge]')].map(badge => badge.textContent)

const sent = of(transfer)
type Call = (typeof sent)['calls'][number]

// a single call, open, counts the six events it raised, toggles to JSON and back, and keeps them inside its row
export const Transfer: StoryObj = {
    ...calls(sent),
    play: async ({canvas, canvasElement}) => {
        await expect(canvas.getByText('6 events')).toBeVisible()
        await expect(canvas.getByText('3× Balances.Deposit')).toBeVisible()
        await userEvent.click(canvas.getByRole('tab', {name: 'JSON'}))
        await expect(canvas.getByText(/"dest"/)).toBeVisible()
        await userEvent.click(canvas.getByRole('tab', {name: 'Table'}))
        await expect(canvas.getByText('dest')).toBeVisible()
        expectCallRowsFit(canvasElement)
    },
}

// a call that raised one event counts it in the singular
export const SingleEvent: StoryObj = {...calls(of(heartbeat)), play: async ({canvas}) => expect(canvas.getByText('1 event')).toBeVisible()}

// a failed call that can't fit its badge beside its name moves the badge under it and omits a zero event count
export const Failed: StoryObj = {
    ...calls(of(failedVoteRemoval)),
    play: async ({canvasElement}) => {
        expect(outcomes(canvasElement)).toEqual(['Failed'])
        const [root] = canvasElement.querySelectorAll<HTMLElement>('[data-slot=collapsible]')
        expect(within(root).queryByText(/\b\d+ events?\b/)).toBeNull()
        expectCallRowsFit(canvasElement)
    },
}

export const BatchAll = calls(of(batchAll))

// the failed item and the one past it, which never ran
export const BatchInterrupted: StoryObj = {
    ...calls(of(batchInterrupted)),
    play: async ({canvasElement}) => expect(outcomes(canvasElement)).toEqual(['Failed', 'Not applied']),
}

// a rolled back batch fails at the root and leaves every call under it without an outcome
export const BatchRolledBack: StoryObj = {
    ...calls(of(failedReferendumSubmission)),
    play: async ({canvasElement}) => expect(outcomes(canvasElement)).toEqual(['Failed', 'Not applied', 'Not applied', 'Not applied']),
}

// nested calls start collapsed, show Dispatched as when opened, and wrap their event count under the name when tight
export const ProxyNested: StoryObj = {
    ...calls(of(proxied)),
    play: async context => {
        const {canvas, canvasElement} = context
        const panel = tabPanel(canvasElement, 'Extrinsic')
        expect(within(panel).getAllByRole('button', {expanded: false})).toHaveLength(4)
        expect(canvas.queryByText('Dispatched as')).toBeNull()
        await expandAll!(context)
        const dispatched = canvas.getAllByText('Dispatched as')
        expect(dispatched).toHaveLength(4)
        for (const el of dispatched) await expect(el).toBeVisible()
        expectCallRowsFit(canvasElement)
    },
}

const twoDepths = of(batchOfProxies)

export const TwoDepths = calls(twoDepths)

export const TwoDepthsPage2: StoryObj = {
    ...calls(twoDepths, '2'),
    play: async ({canvasElement}) => {
        const panel = tabPanel(canvasElement, 'Extrinsic')
        expect(within(panel).getAllByRole('button', {expanded: false})).toHaveLength(11)
        expect(within(panel).queryAllByRole('button', {expanded: true})).toEqual([])
        const indents = [...panel.querySelectorAll<HTMLElement>('[data-slot=collapsible] > div:first-child')].map(el => parseFloat(getComputedStyle(el).paddingLeft))
        expect(indents[0]).toBeGreaterThan(indents[1])
        expectCallRowsFit(canvasElement)
        expectPagersFit(canvasElement)
    },
}

export const ReferendumSubmissionLongArgs: StoryObj = {
    ...calls(of(referendumSubmission)),
    play: async context => {
        const {canvas, canvasElement} = context
        await expandAll!(context)
        await expect(canvas.getByText(/Fund a community translation sprint/)).toBeVisible()
        await expect(canvas.getByText('SmallSpender')).toBeVisible()
        await expect(canvas.getByText('Treasury.spend')).toBeVisible()
        expectCallRowsFit(canvasElement)
    },
}

export const PayoutBatch = calls(payout)

export const PayoutBatchPage2 = calls(payout, '2')

export const PayoutBatchLastPage = calls(payout, lastPage(payout.calls.length))

// a runtime newer than the metadata the explorer ships with leaves only the raw args
export const UnknownRuntime: StoryObj = {
    ...calls({...sent, calls: sent.calls.map((c: Call) => ({...c, block: {specVersion: 999}}))}),
    play: async ({canvas}) => {
        await expect(canvas.queryByRole('tab', {name: 'Table'})).toBeNull()
        await expect(canvas.getByText(/"transfer_keep_alive"|"dest"/)).toBeVisible()
    },
}
